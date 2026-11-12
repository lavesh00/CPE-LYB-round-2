import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { Actor } from '../common/domain';
import { AuditEvent, Notification } from './entities';

export interface EventInput {
  entityType: AuditEvent['entityType'];
  entityId: string;
  listingId?: string | null;
  batchId?: string | null;
  actor: Actor | null;
  action: string;
  fromStatus?: string | null;
  toStatus?: string | null;
  note?: string | null;
  data?: Record<string, unknown> | null;
  at?: Date;
}

/** Writes the append-only audit trail and in-app notifications. */
@Injectable()
export class EventsService {
  constructor(
    @InjectRepository(AuditEvent) private readonly events: Repository<AuditEvent>,
    @InjectRepository(Notification) private readonly notifications: Repository<Notification>,
  ) {}

  /** Pass the transaction's manager so the event commits with the change. */
  record(e: EventInput, manager?: EntityManager) {
    const repo = manager ? manager.getRepository(AuditEvent) : this.events;
    return repo.save(
      repo.create({
        at: e.at ?? new Date(),
        entityType: e.entityType,
        entityId: e.entityId,
        listingId: e.listingId ?? null,
        batchId: e.batchId ?? null,
        actorId: e.actor?.id ?? null,
        actorRole: e.actor?.role ?? 'SYSTEM',
        actorName: e.actor ? e.actor.orgName : 'CPE Platform',
        action: e.action,
        fromStatus: e.fromStatus ?? null,
        toStatus: e.toStatus ?? null,
        note: e.note ?? null,
        data: e.data ?? null,
      }),
    );
  }

  notify(
    userId: string | null | undefined,
    title: string,
    body: string,
    link: string | null,
    manager?: EntityManager,
    at?: Date,
  ) {
    if (!userId) return Promise.resolve(null);
    const repo = manager ? manager.getRepository(Notification) : this.notifications;
    return repo.save(repo.create({ userId, title, body, link, readAt: null, at: at ?? new Date() }));
  }
}
