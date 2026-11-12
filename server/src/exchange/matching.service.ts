import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import type { PlasticType } from '../common/domain';
import { Area, User } from '../users/user.entity';
import { AuditEvent, Batch, Listing } from './entities';
import { MatchRequest, PartnerSnapshot, rankPartners } from './matching';

/** Loads partner facts from the database and hands them to the pure ranker. */
@Injectable()
export class MatchingService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Area) private readonly areas: Repository<Area>,
    @InjectRepository(Listing) private readonly listings: Repository<Listing>,
    @InjectRepository(Batch) private readonly batches: Repository<Batch>,
    @InjectRepository(AuditEvent) private readonly events: Repository<AuditEvent>,
  ) {}

  async snapshots(kind: 'collector' | 'recycler', onlyIds?: string[]): Promise<PartnerSnapshot[]> {
    const role = kind === 'collector' ? 'COLLECTOR' : 'RECYCLER';
    const users = await this.users.find({
      where: onlyIds ? { role, id: In(onlyIds) } : { role },
      relations: { profile: true },
    });
    const areaNames = new Map((await this.areas.find()).map((a) => [a.id, a.name]));
    const ids = users.map((u) => u.id);
    if (ids.length === 0) return [];

    const load = new Map<string, number>();
    const completed = new Map<string, number>();
    const declined = new Map<string, number>();
    const add = (m: Map<string, number>, k: string | null, v: number) => k && m.set(k, (m.get(k) ?? 0) + v);

    if (kind === 'collector') {
      const ls = await this.listings.find({ where: { collectorId: In(ids) } });
      for (const l of ls) {
        if (['REQUESTED', 'ACCEPTED', 'SCHEDULED'].includes(l.status)) add(load, l.collectorId, l.estimatedKg);
        if (l.collectedAt) add(completed, l.collectorId, 1);
      }
      const ev = await this.events.find({ where: { action: 'listing.decline', actorId: In(ids) } });
      for (const e of ev) add(declined, e.actorId, 1);
    } else {
      const bs = await this.batches.find({ where: { recyclerId: In(ids) } });
      for (const b of bs) {
        if (b.status === 'DISPATCHED') add(load, b.recyclerId, b.totalKg);
        if (b.status === 'RECEIVED') add(load, b.recyclerId, b.acceptedKg ?? 0);
        if (b.status === 'RECYCLED') add(completed, b.recyclerId, 1);
      }
    }

    return users
      .filter((u) => u.profile)
      .map((u) => ({
        id: u.id,
        orgName: u.orgName,
        areaName: areaNames.get(u.areaId) ?? u.areaId,
        status: u.status,
        lat: u.lat,
        lng: u.lng,
        acceptedTypes: u.profile!.acceptedTypes,
        serviceRadiusKm: u.profile!.serviceRadiusKm,
        capacityKg: u.profile!.capacityKg,
        minLotKg: u.profile!.minLotKg,
        workingDays: u.profile!.workingDays,
        isAvailable: u.profile!.isAvailable,
        openLoadKg: load.get(u.id) ?? 0,
        completed: completed.get(u.id) ?? 0,
        declined: declined.get(u.id) ?? 0,
      }));
  }

  async rank(req: MatchRequest, onlyIds?: string[]) {
    return rankPartners(req, await this.snapshots(req.kind, onlyIds));
  }

  /** Matches for a listing: collectors to pick it up, recyclers as destination preview. */
  async forListing(l: Listing) {
    const base = {
      plasticType: l.plasticType as PlasticType,
      quantityKg: l.estimatedKg,
      lat: l.lat,
      lng: l.lng,
      date: l.pickupFrom,
    };
    const [collectors, recyclers] = await Promise.all([
      this.rank({ ...base, kind: 'collector', excludeIds: l.declinedCollectorIds }),
      this.rank({ ...base, kind: 'recycler', mode: 'preview', date: undefined }),
    ]);
    return { collectors, recyclers };
  }

  forBatch(b: Batch, origin: { lat: number; lng: number }) {
    return this.rank({
      kind: 'recycler',
      plasticType: b.plasticType,
      quantityKg: b.totalKg,
      lat: origin.lat,
      lng: origin.lng,
    });
  }
}
