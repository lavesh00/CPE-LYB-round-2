import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { IsIn, IsNumber, IsOptional, IsString, IsUrl, Length, Max, Min, ValidateIf } from 'class-validator';
import { DataSource, In, Repository } from 'typeorm';
import { CurrentUser, Roles } from '../common/auth.decorators';
import { Actor, PLASTIC_TYPES, PlasticType, USER_STATUSES, UserStatus } from '../common/domain';
import { BatchesService } from '../exchange/batches.service';
import { AuditEvent, Batch, Classification, EmissionFactor, Listing } from '../exchange/entities';
import { EventsService } from '../exchange/events.service';
import { eventDto, ListingsService } from '../exchange/listings.service';
import { seedDatabase } from '../seed/seed';
import { User } from '../users/user.entity';
import { publicUser } from '../users/users.service';

class StatusDto {
  @IsIn(USER_STATUSES)
  status!: UserStatus;
}

class FactorDto {
  @ValidateIf((o: FactorDto) => o.kgCo2ePerKg !== null)
  @IsNumber()
  @Min(0)
  @Max(20)
  kgCo2ePerKg!: number | null;

  @IsString()
  @Length(3, 600)
  basis!: string;

  @IsString()
  @Length(3, 200)
  source!: string;

  @IsOptional()
  @IsUrl()
  sourceUrl?: string;
}

@Controller('api/admin')
@Roles('ADMIN')
export class AdminController {
  constructor(
    private readonly ds: DataSource,
    private readonly config: ConfigService,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Listing) private readonly listings: Repository<Listing>,
    @InjectRepository(Batch) private readonly batches: Repository<Batch>,
    @InjectRepository(AuditEvent) private readonly events: Repository<AuditEvent>,
    @InjectRepository(Classification) private readonly cls: Repository<Classification>,
    @InjectRepository(EmissionFactor) private readonly factors: Repository<EmissionFactor>,
    private readonly listingsSvc: ListingsService,
    private readonly batchesSvc: BatchesService,
    private readonly audit: EventsService,
  ) {}

  @Get('users')
  async listUsers(@Query('role') role?: string) {
    const rows = await this.users.find({
      where: role ? { role: role as any } : {},
      relations: { profile: true },
      order: { role: 'ASC', orgName: 'ASC' },
    });
    return rows.map(publicUser);
  }

  @Patch('users/:id/status')
  async setStatus(@CurrentUser() a: Actor, @Param('id', ParseUUIDPipe) id: string, @Body() dto: StatusDto) {
    const u = await this.users.findOne({ where: { id } });
    if (!u) throw new NotFoundException('User not found');
    if (u.role === 'ADMIN') throw new ForbiddenException('Admin accounts cannot be changed here');
    const from = u.status;
    u.status = dto.status;
    if (dto.status === 'SUSPENDED') u.tokenVersion += 1;
    await this.users.save(u);
    await this.audit.record({
      entityType: 'user',
      entityId: u.id,
      actor: a,
      action: 'user.status',
      fromStatus: from,
      toStatus: dto.status,
      note: `${u.orgName}: ${from} -> ${dto.status}`,
    });
    if (dto.status === 'ACTIVE' && from === 'PENDING') {
      await this.audit.notify(
        u.id,
        'Account verified',
        'Your partner account is verified. You can now receive matches.',
        null,
      );
    }
    return publicUser(u);
  }

  @Get('operations')
  async operations() {
    const [ls, bs] = await Promise.all([
      this.listings.find({ order: { updatedAt: 'DESC' }, take: 300 }),
      this.batches.find({ order: { updatedAt: 'DESC' }, take: 200 }),
    ]);
    return { listings: await this.listingsSvc.summaries(ls), batches: await this.batchesSvc.summaries(bs) };
  }

  @Get('exceptions')
  async exceptions() {
    const [ls, bs] = await Promise.all([this.listings.find(), this.batches.find()]);
    const listingRows = (await this.listingsSvc.summaries(ls)).filter((l) => l.exceptions.length > 0);
    const batchRows = (await this.batchesSvc.summaries(bs)).filter((b) => b.exceptions.length > 0);
    const noMatch: Array<{
      id: string;
      code: string;
      plasticType: string;
      areaName: string;
      estimatedKg: number;
      reasons: string[];
    }> = [];
    const open = await this.listingsSvc.summaries(ls.filter((l) => l.status === 'LISTED'));
    for (const l of open) {
      const m = await this.listingsSvc.matches(
        { id: '', role: 'ADMIN', email: '', displayName: '', orgName: '' },
        l.id,
      );
      if (m.collectors.candidates.length === 0) {
        noMatch.push({
          id: l.id,
          code: l.code,
          plasticType: l.plasticType,
          areaName: l.areaName,
          estimatedKg: l.estimatedKg,
          reasons: [
            ...new Set(
              m.collectors.excluded.flatMap((e) => e.reasons.map((r) => r.replace(/^\d+(\.\d+)? km away, /, ''))),
            ),
          ].slice(0, 4),
        });
      }
    }
    const overrides = await this.cls.find({
      where: { confirmedBy: In(['HUMAN_OVERRIDE', 'MANUAL']) },
      order: { createdAt: 'DESC' },
      take: 50,
    });
    return {
      listings: listingRows,
      batches: batchRows,
      unmatched: noMatch,
      humanOverrides: overrides.map((c) => ({
        id: c.id,
        aiType: c.aiType,
        aiConfidence: c.aiConfidence,
        confirmedType: c.confirmedType,
        confirmedBy: c.confirmedBy,
        status: c.status,
        createdAt: c.createdAt,
        isSample: c.isSample,
      })),
    };
  }

  @Get('events')
  async audit_(@Query('action') action?: string, @Query('limit') limit?: string) {
    const take = Math.min(500, Math.max(1, Number(limit) || 200));
    const rows = await this.events.find({
      where: action ? { action } : {},
      order: { at: 'DESC' },
      take,
    });
    return rows.map(eventDto);
  }

  @Get('emission-factors')
  listFactors() {
    return this.factors.find({ order: { plasticType: 'ASC' } });
  }

  @Put('emission-factors/:type')
  async setFactor(@CurrentUser() a: Actor, @Param('type') type: string, @Body() dto: FactorDto) {
    if (!(PLASTIC_TYPES as readonly string[]).includes(type)) throw new NotFoundException('Unknown plastic type');
    const prev = await this.factors.findOne({ where: { plasticType: type as PlasticType } });
    const row = this.factors.create({
      plasticType: type as PlasticType,
      kgCo2ePerKg: dto.kgCo2ePerKg,
      basis: dto.basis,
      source: dto.source,
      sourceUrl: dto.sourceUrl ?? null,
      updatedAt: new Date(),
      updatedBy: a.orgName,
    });
    await this.factors.save(row);
    await this.audit.record({
      entityType: 'factor',
      entityId: type,
      actor: a,
      action: 'factor.updated',
      note: `${type}: ${prev?.kgCo2ePerKg ?? 'none'} -> ${dto.kgCo2ePerKg ?? 'none'} kg CO2e/kg (${dto.source})`,
      data: { previous: prev?.kgCo2ePerKg ?? null, next: dto.kgCo2ePerKg },
    });
    return row;
  }

  /** Restores the fictional demonstration dataset. Disabled outside demo mode. */
  @HttpCode(200)
  @Post('demo/reset')
  async reset() {
    if (!this.config.get<boolean>('demoMode')) throw new ForbiddenException('Demo reset is disabled (DEMO_MODE=false)');
    const summary = await seedDatabase(this.ds);
    return { ok: true, ...summary };
  }
}
