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
import { Actor, BatchStatus, PlasticType, QualityGrade } from '../common/domain';
import { round } from '../common/geo';
import { Area, User } from '../users/user.entity';
import { CreateBatchDto, DispatchDto, ReceiveDto, RecycleDto } from './dto';
import { AuditEvent, Batch, Classification, Listing, RewardEntry } from './entities';
import { EventsService } from './events.service';
import { BATCH_TRANSITIONS, BatchAction, checkTransition, LISTING_STATUS_FOR_BATCH } from './lifecycle';
import { eventDto, ListingsService, transitionHttpError } from './listings.service';
import { MatchingService } from './matching.service';

const GRADE_MULTIPLIER: Record<QualityGrade, number> = { A: 1, B: 0.8, C: 0.5 };

@Injectable()
export class BatchesService {
  private readonly pointsPerKg: number;

  constructor(
    private readonly ds: DataSource,
    @InjectRepository(Batch) private readonly batches: Repository<Batch>,
    @InjectRepository(Listing) private readonly listings: Repository<Listing>,
    @InjectRepository(AuditEvent) private readonly events: Repository<AuditEvent>,
    @InjectRepository(Classification) private readonly classifications: Repository<Classification>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Area) private readonly areas: Repository<Area>,
    private readonly matching: MatchingService,
    private readonly listingsSvc: ListingsService,
    private readonly audit: EventsService,
    config: ConfigService,
  ) {
    this.pointsPerKg = config.get<number>('rules.pointsPerKg') ?? 10;
  }

  // ---------------------------------------------------------------- create
  async create(actor: Actor, dto: CreateBatchDto) {
    const ids = [...new Set(dto.listingIds)];
    const ls = await this.listings.find({ where: { id: In(ids) } });
    if (ls.length !== ids.length) throw new NotFoundException('One or more listings were not found');
    for (const l of ls) {
      if (l.collectorId !== actor.id) throw new ForbiddenException(`${l.code} is not assigned to you`);
      if (l.status !== 'COLLECTED') throw new ConflictException(`${l.code} must be collected before batching`);
      if (l.batchId) throw new ConflictException(`${l.code} is already in a batch`);
    }
    const types = new Set(ls.map((l) => l.plasticType));
    if (types.size > 1) {
      throw new BadRequestException(`A batch holds one plastic type. Selected: ${[...types].join(', ')}`);
    }
    const type = ls[0].plasticType;
    const totalKg = round(
      ls.reduce((s, l) => s + (l.actualKg ?? 0), 0),
      1,
    );

    return this.ds.transaction(async (m) => {
      const n = (await m.count(Batch, { where: { plasticType: type } })) + 1;
      const b = m.create(Batch, {
        code: `PX-${type}-${String(n).padStart(4, '0')}-${randomBytes(1).toString('hex').toUpperCase()}`,
        qrToken: randomBytes(18).toString('base64url'),
        collectorId: actor.id,
        plasticType: type,
        totalKg,
        recyclerId: null,
        status: 'OPEN',
        isSample: false,
      });
      await m.save(b);
      for (const l of ls) {
        l.batchId = b.id;
        await m.save(l);
        await this.audit.record(
          {
            entityType: 'listing',
            entityId: l.id,
            listingId: l.id,
            batchId: b.id,
            actor,
            action: 'listing.batched',
            note: `Added to batch ${b.code}`,
          },
          m,
        );
      }
      await this.audit.record(
        {
          entityType: 'batch',
          entityId: b.id,
          batchId: b.id,
          actor,
          action: 'batch.created',
          toStatus: 'OPEN',
          note: `${ls.length} pickup(s), ${totalKg} kg ${type}. QR label issued.`,
          data: { listingCodes: ls.map((l) => l.code), totalKg },
        },
        m,
      );
      return { id: b.id, code: b.code };
    });
  }

  // ---------------------------------------------------------------- reads
  async list(actor: Actor, status?: string) {
    const where: Record<string, unknown> = {};
    if (actor.role === 'COLLECTOR') where.collectorId = actor.id;
    else if (actor.role === 'RECYCLER') where.recyclerId = actor.id;
    else if (actor.role !== 'ADMIN') throw new ForbiddenException();
    if (status) where.status = status;
    const rows = await this.batches.find({ where, order: { updatedAt: 'DESC' } });
    return this.summaries(rows);
  }

  async byCode(actor: Actor, codeOrToken: string) {
    const b = await this.batches.findOne({ where: [{ code: codeOrToken.toUpperCase() }, { qrToken: codeOrToken }] });
    if (!b || !this.canSee(actor, b)) throw new NotFoundException('No batch with that code is assigned to you');
    return { id: b.id };
  }

  async detail(actor: Actor, id: string) {
    const b = await this.mustGet(id);
    if (!this.canSee(actor, b)) throw new ForbiddenException('You do not have access to this batch');
    const [summary] = await this.summaries([b]);
    const ls = await this.listings.find({ where: { batchId: b.id }, order: { collectedAt: 'ASC' } });
    return {
      ...summary,
      qrToken: b.qrToken,
      listings: await this.listingsSvc.summaries(ls),
      custody: await this.custody(b, ls),
      allowedActions: this.allowedActions(actor, b),
    };
  }

  async matches(actor: Actor, id: string) {
    const b = await this.mustGet(id);
    if (actor.role !== 'ADMIN' && b.collectorId !== actor.id) throw new ForbiddenException();
    const collector = await this.users.findOneByOrFail({ id: b.collectorId });
    return this.matching.forBatch(b, collector);
  }

  // ---------------------------------------------------------- transitions
  async dispatch(actor: Actor, id: string, dto: DispatchDto) {
    const b = await this.mustGet(id);
    this.own(actor, b.collectorId);
    const to = this.check('dispatch', b.status, actor);
    const collector = await this.users.findOneByOrFail({ id: b.collectorId });
    const res = await this.matching.forBatch(b, collector);
    const ok = res.candidates.find((c) => c.partnerId === dto.recyclerId);
    if (!ok) {
      const ex = res.excluded.find((e) => e.partnerId === dto.recyclerId);
      throw new ConflictException(
        ex ? `This recycler cannot take the batch: ${ex.reasons.join('; ')}` : 'Unknown recycler',
      );
    }
    return this.apply(actor, b, 'dispatch', to, async (m) => {
      b.recyclerId = dto.recyclerId;
      b.dispatchedAt = new Date();
      await this.audit.notify(
        dto.recyclerId,
        'Batch on its way',
        `${actor.orgName} dispatched ${b.code}: ${b.totalKg} kg ${b.plasticType}.`,
        `/recycler/batches/${b.id}`,
        m,
      );
      return {
        note: `Handed over to ${ok.orgName} (match score ${ok.score})`,
        data: { recyclerId: ok.partnerId, score: ok.score },
      };
    });
  }

  async receive(actor: Actor, id: string, dto: ReceiveDto) {
    const b = await this.mustGet(id);
    this.own(actor, b.recyclerId);
    const action: BatchAction = dto.decision === 'REJECTED' ? 'reject' : 'receive';
    const to = this.check(action, b.status, actor);
    let accepted = 0;
    if (dto.decision !== 'REJECTED') {
      accepted = dto.decision === 'ACCEPTED' ? (dto.acceptedKg ?? dto.receivedKg) : dto.acceptedKg!;
      if (accepted > dto.receivedKg) throw new BadRequestException('Accepted weight cannot exceed received weight');
      if (dto.decision === 'PARTIAL' && accepted >= dto.receivedKg) {
        throw new BadRequestException('For a partial acceptance, accepted weight must be less than received weight');
      }
    }
    const mismatch = dto.verifiedType !== b.plasticType;
    const variance = round(((dto.receivedKg - b.totalKg) / b.totalKg) * 100, 1);

    return this.apply(actor, b, action, to, async (m) => {
      Object.assign(b, {
        verifiedType: dto.verifiedType,
        receivedKg: dto.receivedKg,
        acceptedKg: dto.decision === 'REJECTED' ? 0 : accepted,
        qualityGrade: dto.qualityGrade,
        contaminationPct: dto.contaminationPct,
        decision: dto.decision,
        intakeNotes: [dto.rejectReason, dto.notes].filter(Boolean).join(' | ') || null,
        receivedAt: new Date(),
      });
      const parts = [
        `${dto.decision === 'REJECTED' ? 'Rejected' : dto.decision === 'PARTIAL' ? 'Partially accepted' : 'Accepted'}: ` +
          `received ${dto.receivedKg} kg (${variance > 0 ? '+' : ''}${variance}% vs collector), ` +
          (dto.decision === 'REJECTED' ? '' : `accepted ${accepted} kg, `) +
          `grade ${dto.qualityGrade}, ${dto.contaminationPct}% contamination`,
      ];
      if (mismatch) parts.push(`TYPE MISMATCH: declared ${b.plasticType}, verified ${dto.verifiedType}`);
      if (dto.rejectReason) parts.push(dto.rejectReason);
      const ls = await m.find(Listing, { where: { batchId: b.id } });
      const msg =
        `${actor.orgName} ${dto.decision === 'REJECTED' ? 'rejected' : 'received'} ${b.code}.` +
        (mismatch ? ` Verified as ${dto.verifiedType}.` : '');
      await this.audit.notify(
        b.collectorId,
        dto.decision === 'REJECTED' ? 'Batch rejected' : 'Batch received',
        msg,
        `/collector/batches/${b.id}`,
        m,
      );
      for (const l of ls) {
        await this.audit.notify(
          l.generatorId,
          dto.decision === 'REJECTED'
            ? 'Your plastic was rejected by the recycler'
            : 'Your plastic reached the recycler',
          dto.decision === 'REJECTED'
            ? `${l.code} was part of ${b.code}, rejected at intake: ${dto.rejectReason}`
            : `${l.code} arrived at ${actor.orgName}${mismatch ? ` and was verified as ${dto.verifiedType}, not ${l.plasticType}` : ''}.`,
          `/generator/listings/${l.id}`,
          m,
        );
        if (dto.decision === 'REJECTED') l.closedAt = new Date();
      }
      return {
        note: parts.join('. '),
        data: {
          verifiedType: dto.verifiedType,
          receivedKg: dto.receivedKg,
          acceptedKg: accepted,
          mismatch,
          variancePct: variance,
          decision: dto.decision,
        },
      };
    });
  }

  async recycle(actor: Actor, id: string, dto: RecycleDto) {
    const b = await this.mustGet(id);
    this.own(actor, b.recyclerId);
    const to = this.check('recycle', b.status, actor);
    if (dto.outputKg > (b.acceptedKg ?? 0)) {
      throw new BadRequestException(`Output cannot exceed the ${b.acceptedKg} kg accepted at intake`);
    }
    const yieldPct = round((dto.outputKg / (b.acceptedKg || 1)) * 100, 1);
    return this.apply(actor, b, 'recycle', to, async (m) => {
      b.outputKg = dto.outputKg;
      b.recycledAt = new Date();
      const ls = await m.find(Listing, { where: { batchId: b.id } });
      const awarded = await this.issueRewards(b, ls, m);
      await this.audit.notify(
        b.collectorId,
        'Recycling confirmed',
        `${b.code}: ${dto.outputKg} kg recycled output.`,
        `/collector/batches/${b.id}`,
        m,
      );
      for (const l of ls) {
        l.closedAt = b.recycledAt;
        const pts = awarded.get(l.id) ?? 0;
        await this.audit.notify(
          l.generatorId,
          'Your plastic was recycled',
          `${l.code} was recycled by ${actor.orgName}.` +
            (pts > 0 ? ` You earned ${pts} points.` : ' No points: the material did not match its listed type.'),
          `/generator/listings/${l.id}`,
          m,
        );
      }
      return {
        note: `Recycled output ${dto.outputKg} kg (${yieldPct}% yield on accepted material)`,
        data: { outputKg: dto.outputKg, yieldPct },
      };
    });
  }

  /**
   * Points are earned only now, after the recycler has verified the material.
   * Each listing gets its share of the accepted weight; a type mismatch earns
   * nothing; grade B and C material earns less. Idempotent by (listing, reason).
   */
  private async issueRewards(b: Batch, ls: Listing[], m: EntityManager) {
    const awarded = new Map<string, number>();
    const total = ls.reduce((s, l) => s + (l.actualKg ?? 0), 0) || 1;
    const mismatch = b.verifiedType !== b.plasticType;
    for (const l of ls) {
      const kg = round(((l.actualKg ?? 0) / total) * (b.acceptedKg ?? 0), 1);
      const mult = GRADE_MULTIPLIER[(b.qualityGrade ?? 'C') as QualityGrade];
      const points = mismatch ? 0 : Math.round(kg * this.pointsPerKg * mult);
      const exists = await m.findOne(RewardEntry, { where: { listingId: l.id, reason: 'verified_recycling' } });
      if (exists) continue;
      await m.save(
        m.create(RewardEntry, {
          userId: l.generatorId,
          listingId: l.id,
          batchId: b.id,
          points,
          verifiedKg: kg,
          reason: 'verified_recycling',
          description: mismatch
            ? `${l.code}: recycler verified ${b.verifiedType}, listed as ${l.plasticType}. No points.`
            : `${l.code}: ${kg} kg verified, grade ${b.qualityGrade} (x${mult}) at ${this.pointsPerKg} pts/kg`,
          at: b.recycledAt ?? new Date(),
        }),
      );
      awarded.set(l.id, points);
    }
    return awarded;
  }

  // -------------------------------------------------------------- QR trace
  /**
   * Chain of custody for a QR scan. Anyone with the token sees the material's
   * journey with organisations' types and areas; participants and admins also
   * see names and can act on it.
   */
  async trace(actor: Actor | undefined, token: string) {
    const b = await this.batches.findOne({ where: { qrToken: token } });
    if (!b) throw new NotFoundException('This QR code does not match any batch');
    const full = !!actor && this.canSee(actor, b);
    const ls = await this.listings.find({ where: { batchId: b.id } });
    const [summary] = await this.summaries([b]);
    const gens = new Map(
      (await this.users.find({ where: { id: In(ls.map((l) => l.generatorId)) } })).map((u) => [u.id, u]),
    );
    const areas = new Map((await this.areas.find()).map((a) => [a.id, a.name]));
    const custody = await this.custody(b, ls);
    return {
      access: full ? 'full' : 'public',
      batch: {
        id: full ? b.id : undefined,
        code: b.code,
        status: b.status,
        plasticType: b.plasticType,
        verifiedType: b.verifiedType,
        totalKg: b.totalKg,
        receivedKg: b.receivedKg,
        acceptedKg: b.acceptedKg,
        outputKg: b.outputKg,
        qualityGrade: b.qualityGrade,
        decision: b.decision,
        collectorName: summary.collector?.orgName ?? null,
        recyclerName: summary.recycler?.orgName ?? null,
        createdAt: b.createdAt,
        recycledAt: b.recycledAt,
        isSample: b.isSample,
      },
      sources: ls.map((l) => {
        const g = gens.get(l.generatorId);
        return {
          code: l.code,
          areaName: areas.get(l.areaId) ?? l.areaId,
          generator: full ? (g?.orgName ?? null) : (g?.orgType ?? 'Generator'),
          plasticType: l.plasticType,
          estimatedKg: l.estimatedKg,
          actualKg: l.actualKg,
          collectedAt: l.collectedAt,
        };
      }),
      custody: custody.map((e) => ({
        ...e,
        actorName: full || e.actorRole !== 'GENERATOR' ? e.actorName : 'Generator',
        data: full ? e.data : null,
      })),
      allowedActions: actor ? this.allowedActions(actor, b) : [],
    };
  }

  private async custody(b: Batch, ls: Listing[]) {
    const evs = await this.events.find({
      where: [{ batchId: b.id }, ...(ls.length ? [{ listingId: In(ls.map((l) => l.id)) }] : [])],
      order: { at: 'ASC' },
    });
    const seen = new Set<string>();
    return evs.filter((e) => !seen.has(e.id) && seen.add(e.id)).map(eventDto);
  }

  // -------------------------------------------------------------- helpers
  private async apply(
    actor: Actor,
    b: Batch,
    action: BatchAction,
    to: BatchStatus,
    effect: (m: EntityManager) => Promise<{ note?: string; data?: Record<string, unknown> }>,
  ) {
    return this.ds.transaction(async (m) => {
      const fresh = await m.findOneByOrFail(Batch, { id: b.id });
      if (fresh.status !== b.status)
        throw new ConflictException('This batch changed a moment ago. Refresh and try again.');
      const from = b.status;
      const extra = await effect(m);
      b.status = to;
      await m.save(b);
      await this.audit.record(
        {
          entityType: 'batch',
          entityId: b.id,
          batchId: b.id,
          actor,
          action: `batch.${action}`,
          fromStatus: from,
          toStatus: to,
          note: extra.note ?? BATCH_TRANSITIONS[action].label,
          data: extra.data ?? null,
        },
        m,
      );
      const listingStatus = LISTING_STATUS_FOR_BATCH[to];
      if (listingStatus) {
        const ls = await m.find(Listing, { where: { batchId: b.id } });
        for (const l of ls) {
          const prev = l.status;
          l.status = listingStatus;
          await m.save(l);
          await this.audit.record(
            {
              entityType: 'listing',
              entityId: l.id,
              listingId: l.id,
              batchId: b.id,
              actor,
              action: `listing.batch_${action}`,
              fromStatus: prev,
              toStatus: listingStatus,
              note: `Batch ${b.code}: ${BATCH_TRANSITIONS[action].label.toLowerCase()}`,
            },
            m,
          );
        }
      }
      return { id: b.id, status: b.status };
    });
  }

  private check(action: BatchAction, status: BatchStatus, actor: Actor): BatchStatus {
    try {
      return checkTransition(BATCH_TRANSITIONS, action, status, actor.role);
    } catch (e) {
      transitionHttpError(e);
    }
  }

  private own(actor: Actor, ownerId: string | null) {
    if (ownerId !== actor.id) throw new ForbiddenException('This batch is not assigned to you');
  }

  private canSee(actor: Actor, b: Batch) {
    return actor.role === 'ADMIN' || b.collectorId === actor.id || b.recyclerId === actor.id;
  }

  private async mustGet(id: string) {
    const b = await this.batches.findOne({ where: { id } });
    if (!b) throw new NotFoundException('Batch not found');
    return b;
  }

  allowedActions(actor: Actor, b: Batch): BatchAction[] {
    return (Object.keys(BATCH_TRANSITIONS) as BatchAction[]).filter((a) => {
      const t = BATCH_TRANSITIONS[a];
      if (t.role !== actor.role || !(t.from as readonly string[]).includes(b.status)) return false;
      return actor.role === 'COLLECTOR' ? b.collectorId === actor.id : b.recyclerId === actor.id;
    });
  }

  async summaries(rows: Batch[]) {
    if (rows.length === 0) return [];
    const ids = [...new Set(rows.flatMap((b) => [b.collectorId, b.recyclerId]).filter(Boolean))] as string[];
    const users = new Map((await this.users.find({ where: { id: In(ids) } })).map((u) => [u.id, u]));
    const counts = new Map<string, number>();
    const ls = await this.listings.find({ where: { batchId: In(rows.map((b) => b.id)) } });
    for (const l of ls) counts.set(l.batchId!, (counts.get(l.batchId!) ?? 0) + 1);
    const stalledDays = 7;
    return rows.map((b) => {
      const c = users.get(b.collectorId);
      const r = b.recyclerId ? users.get(b.recyclerId) : undefined;
      const exceptions: string[] = [];
      if (b.verifiedType && b.verifiedType !== b.plasticType)
        exceptions.push(`Verified as ${b.verifiedType}, declared ${b.plasticType}`);
      if (b.status === 'REJECTED') exceptions.push('Rejected at intake');
      if (b.receivedKg !== null && Math.abs((b.receivedKg - b.totalKg) / b.totalKg) > 0.1) {
        exceptions.push(`Intake weight ${b.receivedKg} kg vs ${b.totalKg} kg collected`);
      }
      if (b.status === 'OPEN' && Date.now() - new Date(b.createdAt).getTime() > stalledDays * 86400_000) {
        exceptions.push('Open for more than 7 days');
      }
      return {
        id: b.id,
        code: b.code,
        status: b.status,
        plasticType: b.plasticType as PlasticType,
        totalKg: b.totalKg,
        listingCount: counts.get(b.id) ?? 0,
        collector: c ? { id: c.id, orgName: c.orgName } : null,
        recycler: r ? { id: r.id, orgName: r.orgName } : null,
        dispatchedAt: b.dispatchedAt,
        verifiedType: b.verifiedType,
        receivedKg: b.receivedKg,
        acceptedKg: b.acceptedKg,
        qualityGrade: b.qualityGrade,
        contaminationPct: b.contaminationPct,
        decision: b.decision,
        intakeNotes: b.intakeNotes,
        receivedAt: b.receivedAt,
        outputKg: b.outputKg,
        recycledAt: b.recycledAt,
        createdAt: b.createdAt,
        updatedAt: b.updatedAt,
        exceptions,
        isSample: b.isSample,
      };
    });
  }
}
