import { Body, Controller, Get, HttpCode, NotFoundException, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { CurrentUser, Public, Roles } from '../common/auth.decorators';
import { Actor, BATCH_STATUSES } from '../common/domain';
import { BatchesService } from './batches.service';
import {
  CollectDto,
  CreateBatchDto,
  CreateListingDto,
  DispatchDto,
  ReasonDto,
  ReceiveDto,
  RecycleDto,
  RequestPickupDto,
  ScheduleDto,
} from './dto';
import { Notification, RewardEntry } from './entities';
import { ListingsService } from './listings.service';

const Id = () => new ParseUUIDPipe({ exceptionFactory: () => new NotFoundException('Not found') });

@Controller('api/listings')
export class ListingsController {
  constructor(private readonly svc: ListingsService) {}

  @Roles('GENERATOR')
  @Post()
  create(@CurrentUser() a: Actor, @Body() dto: CreateListingDto) {
    return this.svc.create(a, dto);
  }

  @Roles('GENERATOR')
  @Get('mine')
  mine(@CurrentUser() a: Actor) {
    return this.svc.mine(a);
  }

  @Get(':id')
  detail(@CurrentUser() a: Actor, @Param('id', Id()) id: string) {
    return this.svc.detail(a, id);
  }

  @Roles('GENERATOR', 'ADMIN')
  @Get(':id/matches')
  matches(@CurrentUser() a: Actor, @Param('id', Id()) id: string) {
    return this.svc.matches(a, id);
  }

  @Roles('GENERATOR')
  @HttpCode(200)
  @Post(':id/request')
  request(@CurrentUser() a: Actor, @Param('id', Id()) id: string, @Body() dto: RequestPickupDto) {
    return this.svc.request(a, id, dto);
  }

  @Roles('GENERATOR')
  @HttpCode(200)
  @Post(':id/cancel')
  cancel(@CurrentUser() a: Actor, @Param('id', Id()) id: string, @Body() dto: ReasonDto) {
    return this.svc.cancel(a, id, dto);
  }

  @Roles('COLLECTOR')
  @HttpCode(200)
  @Post(':id/claim')
  claim(@CurrentUser() a: Actor, @Param('id', Id()) id: string) {
    return this.svc.claim(a, id);
  }

  @Roles('COLLECTOR')
  @HttpCode(200)
  @Post(':id/accept')
  accept(@CurrentUser() a: Actor, @Param('id', Id()) id: string) {
    return this.svc.accept(a, id);
  }

  @Roles('COLLECTOR')
  @HttpCode(200)
  @Post(':id/decline')
  decline(@CurrentUser() a: Actor, @Param('id', Id()) id: string, @Body() dto: ReasonDto) {
    return this.svc.decline(a, id, dto);
  }

  @Roles('COLLECTOR')
  @HttpCode(200)
  @Post(':id/schedule')
  schedule(@CurrentUser() a: Actor, @Param('id', Id()) id: string, @Body() dto: ScheduleDto) {
    return this.svc.schedule(a, id, dto);
  }

  @Roles('COLLECTOR')
  @HttpCode(200)
  @Post(':id/collect')
  collect(@CurrentUser() a: Actor, @Param('id', Id()) id: string, @Body() dto: CollectDto) {
    return this.svc.collect(a, id, dto);
  }
}

@Controller('api/collector')
@Roles('COLLECTOR')
export class CollectorController {
  constructor(private readonly svc: ListingsService) {}

  @Get('queue')
  queue(@CurrentUser() a: Actor) {
    return this.svc.collectorQueue(a);
  }

  @Get('nearby')
  nearby(@CurrentUser() a: Actor) {
    return this.svc.nearby(a);
  }

  @Get('history')
  history(@CurrentUser() a: Actor) {
    return this.svc.collectorHistory(a);
  }
}

@Controller('api/batches')
export class BatchesController {
  constructor(private readonly svc: BatchesService) {}

  @Roles('COLLECTOR')
  @Post()
  create(@CurrentUser() a: Actor, @Body() dto: CreateBatchDto) {
    return this.svc.create(a, dto);
  }

  @Roles('COLLECTOR', 'RECYCLER', 'ADMIN')
  @Get()
  list(@CurrentUser() a: Actor, @Query('status') status?: string) {
    return this.svc.list(a, status && (BATCH_STATUSES as readonly string[]).includes(status) ? status : undefined);
  }

  @Roles('COLLECTOR', 'RECYCLER', 'ADMIN')
  @Get('lookup/:code')
  lookup(@CurrentUser() a: Actor, @Param('code') code: string) {
    return this.svc.byCode(a, code.trim().slice(0, 60));
  }

  @Roles('COLLECTOR', 'RECYCLER', 'ADMIN')
  @Get(':id')
  detail(@CurrentUser() a: Actor, @Param('id', Id()) id: string) {
    return this.svc.detail(a, id);
  }

  @Roles('COLLECTOR', 'ADMIN')
  @Get(':id/matches')
  matches(@CurrentUser() a: Actor, @Param('id', Id()) id: string) {
    return this.svc.matches(a, id);
  }

  @Roles('COLLECTOR')
  @HttpCode(200)
  @Post(':id/dispatch')
  dispatch(@CurrentUser() a: Actor, @Param('id', Id()) id: string, @Body() dto: DispatchDto) {
    return this.svc.dispatch(a, id, dto);
  }

  @Roles('RECYCLER')
  @HttpCode(200)
  @Post(':id/receive')
  receive(@CurrentUser() a: Actor, @Param('id', Id()) id: string, @Body() dto: ReceiveDto) {
    return this.svc.receive(a, id, dto);
  }

  @Roles('RECYCLER')
  @HttpCode(200)
  @Post(':id/recycle')
  recycle(@CurrentUser() a: Actor, @Param('id', Id()) id: string, @Body() dto: RecycleDto) {
    return this.svc.recycle(a, id, dto);
  }
}

@Controller('api/trace')
export class TraceController {
  constructor(private readonly svc: BatchesService) {}

  /** QR target. Public, limited view; signed-in participants get full detail. */
  @Public()
  @Get(':token')
  trace(@CurrentUser() a: Actor | undefined, @Param('token') token: string) {
    if (!/^[A-Za-z0-9_-]{10,40}$/.test(token)) throw new NotFoundException('This QR code does not match any batch');
    return this.svc.trace(a, token);
  }
}

@Controller('api/notifications')
export class NotificationsController {
  constructor(@InjectRepository(Notification) private readonly repo: Repository<Notification>) {}

  @Get()
  async list(@CurrentUser() a: Actor) {
    const items = await this.repo.find({ where: { userId: a.id }, order: { at: 'DESC' }, take: 50 });
    const unread = await this.repo.count({ where: { userId: a.id, readAt: IsNull() } });
    return { unread, items };
  }

  @HttpCode(200)
  @Post('read-all')
  async readAll(@CurrentUser() a: Actor) {
    await this.repo.update({ userId: a.id, readAt: IsNull() }, { readAt: new Date() });
    return { ok: true };
  }

  @HttpCode(200)
  @Post(':id/read')
  async read(@CurrentUser() a: Actor, @Param('id', Id()) id: string) {
    await this.repo.update({ id, userId: a.id }, { readAt: new Date() });
    return { ok: true };
  }
}

@Controller('api/rewards')
@Roles('GENERATOR')
export class RewardsController {
  constructor(@InjectRepository(RewardEntry) private readonly repo: Repository<RewardEntry>) {}

  @Get('me')
  async me(@CurrentUser() a: Actor) {
    const entries = await this.repo.find({ where: { userId: a.id }, order: { at: 'DESC' } });
    return {
      balance: entries.reduce((s, e) => s + e.points, 0),
      verifiedKg: Math.round(entries.reduce((s, e) => s + e.verifiedKg, 0) * 10) / 10,
      entries,
      rule: 'Points are issued only after a recycler verifies and recycles the material: 10 points per verified kg, x0.8 for grade B, x0.5 for grade C, and none if the material was not the type listed.',
    };
  }
}
