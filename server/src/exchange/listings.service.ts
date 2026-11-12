import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'crypto';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { Actor, ConfirmedBy, ListingStatus } from '../common/domain';
import { fmtSlot, round } from '../common/geo';
import { toClassificationDto } from '../classification/classification.service';
import { Area, User } from '../users/user.entity';
import { CollectDto, CreateListingDto, ReasonDto, RequestPickupDto, ScheduleDto } from './dto';
import { AuditEvent, Batch, Classification, Listing } from './entities';
import { EventsService } from './events.service';
import { checkTransition, LISTING_TRANSITIONS, ListingAction, TransitionError } from './lifecycle';
import { MatchingService } from './matching.service';
import { rankPartners } from './matching';

export function transitionHttpError(e: unknown): never {
  if (e instanceof TransitionError) {
    throw e.kind === 'ROLE' ? new ForbiddenException(e.message) : new ConflictException(e.message);
  }
  throw e;
}

const code = (prefix: string) => `${prefix}-${randomBytes(3).toString('hex').toUpperCase()}`;

@Injectable()
export class ListingsService {
  private readonly tolerancePct: number;
  private readonly stalledDays: number;

  constructor(
    private readonly ds: DataSource,
    @InjectRepository(Listing) private readonly listings: Repository<Listing>,
    @InjectRepository(Classification) private readonly classifications: Repository<Classification>,
    @InjectRepository(Batch) private readonly batches: Repository<Batch>,
    @InjectRepository(AuditEvent) private readonly events: Repository<AuditEvent>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Area) private readonly areas: Repository<Area>,
    private readonly matching: MatchingService,
    private readonly audit: EventsService,
    config: ConfigService,
  ) {
    this.tolerancePct = config.get<number>('rules.weightTolerancePct') ?? 15;
    this.stalledDays = config.get<number>('rules.stalledDays') ?? 7;
  }

  // ---------------------------------------------------------------- create
  async create(actor: Actor, dto: CreateListingDto) {
    const c = await this.classifications.findOne({ where: { id: dto.classificationId } });
    if (!c || c.userId !== actor.id) throw new NotFoundException('Photo classification not found');
    if (await this.listings.findOne({ where: { classificationId: c.id } })) {
      throw new ConflictException('A listing already exists for this photo');
    }
    if (c.reviewRequired && !dto.reviewed) {
      throw new BadRequestException(
        'This classification needs your review. Confirm the plastic type before publishing.',
      );
    }
    const from = new Date(dto.pickupFrom);
    const to = new Date(dto.pickupTo);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (from < today) throw new BadRequestException('Pickup window cannot start in the past');
    if (to < from) throw new BadRequestException('Pickup window end must be after its start');
    if (to.getTime() - from.getTime() > 30 * 86400_000) {
      throw new BadRequestException('Pickup window can be at most 30 days long');
    }

    let confirmedBy: ConfirmedBy;
    if (c.status !== 'OK') confirmedBy = 'MANUAL';
    else if (c.aiType !== dto.plasticType) confirmedBy = 'HUMAN_OVERRIDE';
    else confirmedBy = c.reviewRequired ? 'HUMAN_CONFIRMED' : 'AI_ACCEPTED';

    const gen = await this.users.findOneByOrFail({ id: actor.id });
    return this.ds.transaction(async (m) => {
      c.confirmedType = dto.plasticType;
      c.confirmedBy = confirmedBy;
      await m.save(c);
      const l = m.create(Listing, {
        code: code('LST'),
        generatorId: actor.id,
        classificationId: c.id,
        plasticType: dto.plasticType,
        estimatedKg: dto.estimatedKg,
        actualKg: null,
        weightVariancePct: null,
        areaId: gen.areaId,
        lat: gen.lat,
        lng: gen.lng,
        address: gen.address,
        pickupFrom: from,
        pickupTo: to,
        notes: dto.notes?.trim() || null,
        status: 'LISTED',
        collectorId: null,
        declinedCollectorIds: [],
        batchId: null,
        isSample: false,
      });
      await m.save(l);
      await this.audit.record(
        {
          entityType: 'listing',
          entityId: l.id,
          listingId: l.id,
          actor,
          action: 'listing.created',
          toStatus: 'LISTED',
          note: `${dto.estimatedKg} kg of ${dto.plasticType} listed`,
          data: {
            aiStatus: c.status,
            aiType: c.aiType,
            aiConfidence: c.aiConfidence,
            confirmedType: dto.plasticType,
            confirmedBy,
            estimatedKg: dto.estimatedKg,
          },
        },
        m,
      );
      return { id: l.id, code: l.code };
    });
  }

  // ---------------------------------------------------------------- reads
  async mine(actor: Actor) {
    const rows = await this.listings.find({ where: { generatorId: actor.id }, order: { createdAt: 'DESC' } });
    return this.summaries(rows);
  }

  async collectorQueue(actor: Actor) {
    const rows = await this.listings.find({
      where: { collectorId: actor.id, status: In(['REQUESTED', 'ACCEPTED', 'SCHEDULED', 'COLLECTED']) },
      order: { updatedAt: 'DESC' },
    });
    return this.summaries(rows.filter((l) => !(l.status === 'COLLECTED' && l.batchId)));
  }

  async collectorHistory(actor: Actor) {
    const rows = await this.listings.find({
      where: { collectorId: actor.id, status: In(['COLLECTED', 'IN_TRANSIT', 'RECEIVED', 'RECYCLED', 'REJECTED']) },
      order: { collectedAt: 'DESC' },
      take: 200,
    });
    return this.summaries(rows);
  }

  /** Open listings this collector could take: they pass every hard filter. */
  async nearby(actor: Actor) {
    const open = await this.listings.find({ where: { status: 'LISTED' }, order: { createdAt: 'DESC' } });
    const [me] = await this.matching.snapshots('collector', [actor.id]);
    if (!me) return { listings: [], profile: null };
    const result = [] as Array<Awaited<ReturnType<ListingsService['summaries']>>[number] & { match: unknown }>;
    const summaries = await this.summaries(open);
    for (const l of open) {
      const r = rankPartners(
        {
          kind: 'collector',
          plasticType: l.plasticType,
          quantityKg: l.estimatedKg,
          lat: l.lat,
          lng: l.lng,
          date: l.pickupFrom,
          excludeIds: l.declinedCollectorIds,
        },
        [me],
      );
      const s = summaries.find((x) => x.id === l.id)!;
      result.push({ ...s, match: r.candidates[0] ?? { excluded: true, reasons: r.excluded[0]?.reasons ?? [] } });
    }
    return {
      profile: { lat: me.lat, lng: me.lng, serviceRadiusKm: me.serviceRadiusKm, acceptedTypes: me.acceptedTypes },
      listings: result,
    };
  }

  async detail(actor: Actor, id: string) {
    const l = await this.listings.findOne({ where: { id } });
    if (!l) throw new NotFoundException('Listing not found');
    const batch = l.batchId ? await this.batches.findOne({ where: { id: l.batchId } }) : null;
    const canSee =
      actor.role === 'ADMIN' ||
      l.generatorId === actor.id ||
      l.collectorId === actor.id ||
      (actor.role === 'COLLECTOR' && l.status === 'LISTED') ||
      (actor.role === 'RECYCLER' && batch?.recyclerId === actor.id);
    if (!canSee) throw new ForbiddenException('You do not have access to this listing');

    const [summary] = await this.summaries([l]);
    const c = l.classificationId ? await this.classifications.findOne({ where: { id: l.classificationId } }) : null;
    const timeline = await this.events.find({ where: { listingId: l.id }, order: { at: 'ASC' } });
    const batchEvents = batch
      ? await this.events.find({ where: { batchId: batch.id, entityType: 'batch' }, order: { at: 'ASC' } })
      : [];
    const recycler = batch?.recyclerId ? await this.users.findOne({ where: { id: batch.recyclerId } }) : null;

    return {
      ...summary,
      notes: l.notes,
      address: l.generatorId === actor.id || actor.role !== 'GENERATOR' ? l.address : null,
      classification: c ? toClassificationDto(c) : null,
      batch: batch
        ? {
            id: batch.id,
            code: batch.code,
            status: batch.status,
            qrToken: batch.qrToken,
            totalKg: batch.totalKg,
            recyclerName: recycler?.orgName ?? null,
            verifiedType: batch.verifiedType,
            receivedKg: batch.receivedKg,
            acceptedKg: batch.acceptedKg,
            qualityGrade: batch.qualityGrade,
            decision: batch.decision,
            outputKg: batch.outputKg,
          }
        : null,
      timeline: [...timeline, ...batchEvents.filter((e) => !timeline.some((t) => t.id === e.id))]
        .sort((a, b) => +new Date(a.at) - +new Date(b.at))
        .map(eventDto),
      allowedActions: this.allowedActions(actor, l),
    };
  }

  async matches(actor: Actor, id: string) {
    const l = await this.mustGet(id);
    if (actor.role !== 'ADMIN' && l.generatorId !== actor.id) throw new ForbiddenException();
    return this.matching.forListing(l);
  }

  // ---------------------------------------------------------- transitions
  async request(actor: Actor, id: string, dto: RequestPickupDto) {
    const l = await this.mustGet(id);
    this.own(actor, l.generatorId);
    const to = this.check('request', l.status, actor);
    const res = await this.matching.forListing(l);
    const ok = res.collectors.candidates.find((c) => c.partnerId === dto.collectorId);
    if (!ok) {
      const ex = res.collectors.excluded.find((e) => e.partnerId === dto.collectorId);
      throw new ConflictException(
        ex ? `This collector cannot take the listing: ${ex.reasons.join('; ')}` : 'Unknown collector',
      );
    }
    return this.apply(actor, l, 'request', to, async (m) => {
      l.collectorId = dto.collectorId;
      l.requestedAt = new Date();
      await this.audit.notify(
        dto.collectorId,
        'New pickup request',
        `${actor.orgName} requests a pickup of ${l.estimatedKg} kg ${l.plasticType} (${l.code}).`,
        `/collector/listings/${l.id}`,
        m,
      );
      return {
        note: `Requested ${ok.orgName} (match score ${ok.score})`,
        data: { collectorId: ok.partnerId, score: ok.score },
      };
    });
  }

  async claim(actor: Actor, id: string) {
    const l = await this.mustGet(id);
    const to = this.check('claim', l.status, actor);
    const res = await this.matching.rank(
      {
        kind: 'collector',
        plasticType: l.plasticType,
        quantityKg: l.estimatedKg,
        lat: l.lat,
        lng: l.lng,
        date: l.pickupFrom,
        excludeIds: l.declinedCollectorIds,
      },
      [actor.id],
    );
    if (!res.candidates[0]) {
      throw new ConflictException(
        `You cannot take this listing: ${res.excluded[0]?.reasons.join('; ') ?? 'not eligible'}`,
      );
    }
    return this.apply(actor, l, 'claim', to, async (m) => {
      l.collectorId = actor.id;
      l.requestedAt = new Date();
      l.acceptedAt = new Date();
      await this.audit.notify(
        l.generatorId,
        'A collector will pick up your plastic',
        `${actor.orgName} accepted ${l.code} (${l.estimatedKg} kg ${l.plasticType}).`,
        `/generator/listings/${l.id}`,
        m,
      );
      return { note: `Claimed from nearby listings (match score ${res.candidates[0].score})` };
    });
  }

  async accept(actor: Actor, id: string) {
    const l = await this.mustGet(id);
    this.own(actor, l.collectorId);
    const to = this.check('accept', l.status, actor);
    return this.apply(actor, l, 'accept', to, async (m) => {
      l.acceptedAt = new Date();
      await this.audit.notify(
        l.generatorId,
        'Pickup request accepted',
        `${actor.orgName} accepted ${l.code}.`,
        `/generator/listings/${l.id}`,
        m,
      );
      return {};
    });
  }

  async decline(actor: Actor, id: string, dto: ReasonDto) {
    const l = await this.mustGet(id);
    this.own(actor, l.collectorId);
    const to = this.check('decline', l.status, actor);
    return this.apply(actor, l, 'decline', to, async (m) => {
      l.declinedCollectorIds = [...l.declinedCollectorIds, actor.id];
      l.collectorId = null;
      l.requestedAt = null;
      l.acceptedAt = null;
      l.scheduledFor = null;
      await this.audit.notify(
        l.generatorId,
        'Collector declined your pickup',
        `${actor.orgName} declined ${l.code}: ${dto.reason}. Choose another collector.`,
        `/generator/listings/${l.id}`,
        m,
      );
      return { note: dto.reason };
    });
  }

  async schedule(actor: Actor, id: string, dto: ScheduleDto) {
    const l = await this.mustGet(id);
    this.own(actor, l.collectorId);
    const to = this.check('schedule', l.status, actor);
    const when = new Date(dto.scheduledFor);
    const dayStart = new Date(l.pickupFrom);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(l.pickupTo);
    dayEnd.setHours(23, 59, 59, 999);
    if (when < dayStart || when > dayEnd) {
      throw new BadRequestException(
        `Pick a time inside the generator's window (${dayStart.toDateString()} - ${dayEnd.toDateString()})`,
      );
    }
    const rescheduled = l.status === 'SCHEDULED';
    return this.apply(actor, l, 'schedule', to, async (m) => {
      l.scheduledFor = when;
      await this.audit.notify(
        l.generatorId,
        rescheduled ? 'Pickup rescheduled' : 'Pickup scheduled',
        `${actor.orgName} will collect ${l.code} on ${when.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}.`,
        `/generator/listings/${l.id}`,
        m,
      );
      return {
        note: `${rescheduled ? 'Rescheduled' : 'Scheduled'} for ${fmtSlot(when)}`,
        data: { scheduledFor: when.toISOString() },
      };
    });
  }

  async collect(actor: Actor, id: string, dto: CollectDto) {
    const l = await this.mustGet(id);
    this.own(actor, l.collectorId);
    const to = this.check('collect', l.status, actor);
    const variance = round(((dto.actualKg - l.estimatedKg) / l.estimatedKg) * 100, 1);
    const flagged = Math.abs(variance) > this.tolerancePct;
    return this.apply(actor, l, 'collect', to, async (m) => {
      l.actualKg = dto.actualKg;
      l.weightVariancePct = variance;
      l.collectedAt = new Date();
      await this.audit.notify(
        l.generatorId,
        'Plastic collected',
        `${actor.orgName} collected ${dto.actualKg} kg for ${l.code} (you estimated ${l.estimatedKg} kg).`,
        `/generator/listings/${l.id}`,
        m,
      );
      return {
        note:
          `Weighed ${dto.actualKg} kg (estimate ${l.estimatedKg} kg, ${variance > 0 ? '+' : ''}${variance}%)` +
          (flagged ? ` - exceeds ${this.tolerancePct}% tolerance` : '') +
          (dto.note ? `. ${dto.note}` : ''),
        data: { actualKg: dto.actualKg, estimatedKg: l.estimatedKg, variancePct: variance, flagged },
      };
    });
  }

  async cancel(actor: Actor, id: string, dto: ReasonDto) {
    const l = await this.mustGet(id);
    this.own(actor, l.generatorId);
    const to = this.check('cancel', l.status, actor);
    const collectorId = l.collectorId;
    return this.apply(actor, l, 'cancel', to, async (m) => {
      l.cancelReason = dto.reason;
      l.closedAt = new Date();
      await this.audit.notify(
        collectorId,
        'Pickup cancelled',
        `${actor.orgName} cancelled ${l.code}: ${dto.reason}`,
        `/collector`,
        m,
      );
      return { note: dto.reason };
    });
  }

  // -------------------------------------------------------------- helpers
  private async apply(
    actor: Actor,
    l: Listing,
    action: ListingAction,
    to: ListingStatus,
    effect: (m: EntityManager) => Promise<{ note?: string; data?: Record<string, unknown> }>,
  ) {
    return this.ds.transaction(async (m) => {
      // Re-read inside the transaction so two concurrent clicks cannot both win.
      const fresh = await m.findOneByOrFail(Listing, { id: l.id });
      if (fresh.status !== l.status)
        throw new ConflictException('This listing changed a moment ago. Refresh and try again.');
      const from = l.status;
      const extra = await effect(m);
      l.status = to;
      await m.save(l);
      await this.audit.record(
        {
          entityType: 'listing',
          entityId: l.id,
          listingId: l.id,
          actor,
          action: `listing.${action}`,
          fromStatus: from,
          toStatus: to,
          note: extra.note ?? LISTING_TRANSITIONS[action].label,
          data: extra.data ?? null,
        },
        m,
      );
      return { id: l.id, status: l.status };
    });
  }

  private check(action: ListingAction, status: ListingStatus, actor: Actor): ListingStatus {
    try {
      return checkTransition(LISTING_TRANSITIONS, action, status, actor.role);
    } catch (e) {
      transitionHttpError(e);
    }
  }

  private own(actor: Actor, ownerId: string | null) {
    if (ownerId !== actor.id) throw new ForbiddenException('This listing is not assigned to you');
  }

  private async mustGet(id: string) {
    const l = await this.listings.findOne({ where: { id } });
    if (!l) throw new NotFoundException('Listing not found');
    return l;
  }

  allowedActions(actor: Actor, l: Listing): ListingAction[] {
    return (Object.keys(LISTING_TRANSITIONS) as ListingAction[]).filter((a) => {
      const t = LISTING_TRANSITIONS[a];
      if (t.role !== actor.role || !(t.from as readonly string[]).includes(l.status)) return false;
      if (actor.role === 'GENERATOR') return l.generatorId === actor.id;
      if (a === 'claim') return true;
      return l.collectorId === actor.id;
    });
  }

  exceptionsFor(l: Listing, batch?: Batch | null): string[] {
    const out: string[] = [];
    if (l.weightVariancePct !== null && Math.abs(l.weightVariancePct) > this.tolerancePct) {
      out.push(`Weight differs from estimate by ${l.weightVariancePct}%`);
    }
    if (batch?.verifiedType && batch.verifiedType !== l.plasticType) {
      out.push(`Recycler found ${batch.verifiedType}, listed as ${l.plasticType}`);
    }
    if (batch?.status === 'REJECTED') out.push('Batch rejected at recycler intake');
    if (l.status === 'COLLECTED' && l.collectedAt) {
      const days = (Date.now() - new Date(l.collectedAt).getTime()) / 86400_000;
      if (days > this.stalledDays) out.push(`Collected ${Math.floor(days)} days ago and not yet dispatched`);
    }
    return out;
  }

  async summaries(rows: Listing[]) {
    if (rows.length === 0) return [];
    const userIds = [...new Set(rows.flatMap((l) => [l.generatorId, l.collectorId]).filter(Boolean))] as string[];
    const users = new Map((await this.users.find({ where: { id: In(userIds) } })).map((u) => [u.id, u]));
    const areas = new Map((await this.areas.find()).map((a) => [a.id, a.name]));
    const batchIds = [...new Set(rows.map((l) => l.batchId).filter(Boolean))] as string[];
    const batches = new Map(
      (batchIds.length ? await this.batches.find({ where: { id: In(batchIds) } }) : []).map((b) => [b.id, b]),
    );
    const clsIds = rows.map((l) => l.classificationId).filter(Boolean) as string[];
    const cls = new Map(
      (clsIds.length ? await this.classifications.find({ where: { id: In(clsIds) } }) : []).map((c) => [c.id, c]),
    );
    return rows.map((l) => {
      const g = users.get(l.generatorId);
      const col = l.collectorId ? users.get(l.collectorId) : undefined;
      const b = l.batchId ? batches.get(l.batchId) : undefined;
      const c = l.classificationId ? cls.get(l.classificationId) : undefined;
      return {
        id: l.id,
        code: l.code,
        status: l.status,
        plasticType: l.plasticType,
        estimatedKg: l.estimatedKg,
        actualKg: l.actualKg,
        weightVariancePct: l.weightVariancePct,
        areaId: l.areaId,
        areaName: areas.get(l.areaId) ?? l.areaId,
        lat: l.lat,
        lng: l.lng,
        pickupFrom: l.pickupFrom,
        pickupTo: l.pickupTo,
        scheduledFor: l.scheduledFor,
        requestedAt: l.requestedAt,
        collectedAt: l.collectedAt,
        createdAt: l.createdAt,
        updatedAt: l.updatedAt,
        generator: g ? { id: g.id, orgName: g.orgName, orgType: g.orgType } : null,
        collector: col ? { id: col.id, orgName: col.orgName } : null,
        batchId: l.batchId,
        batchCode: b?.code ?? null,
        classificationId: l.classificationId,
        aiType: c?.aiType ?? null,
        aiConfidence: c?.aiConfidence ?? null,
        confirmedBy: c?.confirmedBy ?? null,
        exceptions: this.exceptionsFor(l, b),
        isSample: l.isSample,
      };
    });
  }
}

export function eventDto(e: AuditEvent) {
  return {
    id: e.id,
    at: e.at,
    entityType: e.entityType,
    entityId: e.entityId,
    listingId: e.listingId,
    batchId: e.batchId,
    actorRole: e.actorRole,
    actorName: e.actorName,
    action: e.action,
    fromStatus: e.fromStatus,
    toStatus: e.toStatus,
    note: e.note,
    data: e.data,
  };
}
