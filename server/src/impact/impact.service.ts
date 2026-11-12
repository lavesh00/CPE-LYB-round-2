import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Actor } from '../common/domain';
import { AuditEvent, Batch, Classification, EmissionFactor, Listing } from '../exchange/entities';
import { Area, User } from '../users/user.entity';
import { computeImpact, ImpactFilters } from './impact.calc';

@Injectable()
export class ImpactService {
  constructor(
    @InjectRepository(Listing) private readonly listings: Repository<Listing>,
    @InjectRepository(Batch) private readonly batches: Repository<Batch>,
    @InjectRepository(Classification) private readonly cls: Repository<Classification>,
    @InjectRepository(EmissionFactor) private readonly factors: Repository<EmissionFactor>,
    @InjectRepository(AuditEvent) private readonly events: Repository<AuditEvent>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Area) private readonly areas: Repository<Area>,
  ) {}

  /** Same calculation for every role; only the set of records differs. */
  async report(actor: Actor, filters: ImpactFilters) {
    let listings: Listing[];
    let batches: Batch[];
    if (actor.role === 'ADMIN') {
      [listings, batches] = await Promise.all([this.listings.find(), this.batches.find()]);
    } else if (actor.role === 'GENERATOR') {
      listings = await this.listings.find({ where: { generatorId: actor.id } });
      batches = await this.batchesFor(listings);
    } else if (actor.role === 'COLLECTOR') {
      listings = await this.listings.find({ where: { collectorId: actor.id } });
      batches = await this.batchesFor(listings);
    } else {
      batches = await this.batches.find({ where: { recyclerId: actor.id } });
      listings = batches.length ? await this.listings.find({ where: { batchId: In(batches.map((b) => b.id)) } }) : [];
    }
    const clsIds = listings.map((l) => l.classificationId).filter(Boolean) as string[];
    const [classifications, factors, areas, users, declineEvents] = await Promise.all([
      clsIds.length ? this.cls.find({ where: { id: In(clsIds) } }) : Promise.resolve([]),
      this.factors.find(),
      this.areas.find(),
      this.users.find({ where: { role: In(['COLLECTOR', 'RECYCLER']) } }),
      this.events.find({ where: { action: 'listing.decline' } }),
    ]);
    const declines = new Map<string, number>();
    for (const e of declineEvents) if (e.actorId) declines.set(e.actorId, (declines.get(e.actorId) ?? 0) + 1);
    return {
      scope: actor.role,
      ...computeImpact({
        listings,
        batches,
        classifications,
        factors,
        areaNames: new Map(areas.map((a) => [a.id, a.name])),
        orgNames: new Map(users.map((u) => [u.id, u.orgName])),
        declines,
        filters,
      }),
      factors,
      generatedAt: new Date(),
    };
  }

  private async batchesFor(listings: Listing[]) {
    const ids = [...new Set(listings.map((l) => l.batchId).filter(Boolean))] as string[];
    return ids.length ? this.batches.find({ where: { id: In(ids) } }) : [];
  }
}
