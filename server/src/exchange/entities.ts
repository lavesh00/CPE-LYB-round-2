import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { dateColumn } from '../common/db';
import type {
  AiType,
  BatchStatus,
  ConfirmedBy,
  IntakeDecision,
  ListingStatus,
  PlasticType,
  QualityGrade,
  Role,
} from '../common/domain';

/** One photo sent for identification, and what the human finally decided. */
@Entity('classifications')
export class Classification {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column({ type: 'varchar', length: 36 })
  userId!: string;

  @Column({ type: 'varchar', nullable: true })
  imageFile!: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  imageSha256!: string | null;

  /** gemini | none (provider unavailable) | sample (fictional seed record) */
  @Column({ type: 'varchar', length: 16 })
  provider!: string;

  @Column({ type: 'varchar', nullable: true })
  model!: string | null;

  /** OK | UNAVAILABLE | INVALID */
  @Column({ type: 'varchar', length: 12 })
  status!: 'OK' | 'UNAVAILABLE' | 'INVALID';

  @Column({ type: 'varchar', nullable: true })
  errorCode!: string | null;

  @Column({ type: 'varchar', length: 10, nullable: true })
  aiType!: AiType | null;

  /** Model's self-reported confidence. Not a calibrated probability. */
  @Column({ type: 'float', nullable: true })
  aiConfidence!: number | null;

  @Column({ type: 'simple-json' })
  observations!: string[];

  @Column({ type: 'text', nullable: true })
  reason!: string | null;

  @Column({ type: 'boolean', default: false })
  mixedMaterials!: boolean;

  @Column({ type: 'boolean', default: false })
  contaminationVisible!: boolean;

  @Column({ type: 'boolean', default: true })
  reviewRequired!: boolean;

  @Column({ type: 'simple-json' })
  reviewReasons!: string[];

  @Column({ type: 'varchar', length: 10, nullable: true })
  confirmedType!: PlasticType | null;

  @Column({ type: 'varchar', length: 16, nullable: true })
  confirmedBy!: ConfirmedBy | null;

  @Column({ type: 'boolean', default: false })
  cached!: boolean;

  @Column({ type: 'int', nullable: true })
  latencyMs!: number | null;

  @Column({ type: 'boolean', default: false })
  isSample!: boolean;

  @CreateDateColumn()
  createdAt!: Date;
}

/**
 * A quantity of one plastic type offered by a generator. The listing carries
 * its own pickup record (collector, slot, actual weight) because a listing has
 * at most one active pickup; declined collectors are remembered separately.
 */
@Entity('listings')
export class Listing {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 16 })
  code!: string;

  @Index()
  @Column({ type: 'varchar', length: 36 })
  generatorId!: string;

  @Column({ type: 'varchar', length: 36, nullable: true })
  classificationId!: string | null;

  @Index()
  @Column({ type: 'varchar', length: 10 })
  plasticType!: PlasticType;

  @Column({ type: 'float' })
  estimatedKg!: number;

  @Column({ type: 'float', nullable: true })
  actualKg!: number | null;

  @Column({ type: 'float', nullable: true })
  weightVariancePct!: number | null;

  @Index()
  @Column({ type: 'varchar', length: 40 })
  areaId!: string;

  @Column({ type: 'float' })
  lat!: number;

  @Column({ type: 'float' })
  lng!: number;

  @Column({ type: 'varchar' })
  address!: string;

  @Column(dateColumn(false))
  pickupFrom!: Date;

  @Column(dateColumn(false))
  pickupTo!: Date;

  @Column({ type: 'text', nullable: true })
  notes!: string | null;

  @Index()
  @Column({ type: 'varchar', length: 12, default: 'LISTED' })
  status!: ListingStatus;

  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  collectorId!: string | null;

  @Column({ type: 'simple-json' })
  declinedCollectorIds!: string[];

  @Column(dateColumn())
  requestedAt!: Date | null;

  @Column(dateColumn())
  acceptedAt!: Date | null;

  @Column(dateColumn())
  scheduledFor!: Date | null;

  @Column(dateColumn())
  collectedAt!: Date | null;

  @Column(dateColumn())
  closedAt!: Date | null;

  @Column({ type: 'text', nullable: true })
  cancelReason!: string | null;

  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  batchId!: string | null;

  @Column({ type: 'boolean', default: false })
  isSample!: boolean;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}

/**
 * A collector's consolidated load of one plastic type, labelled with a QR
 * code, travelling to one recycler. Intake and recycling results live here.
 */
@Entity('batches')
export class Batch {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 20 })
  code!: string;

  /** Unguessable token printed in the QR code. */
  @Index({ unique: true })
  @Column({ type: 'varchar', length: 40 })
  qrToken!: string;

  @Index()
  @Column({ type: 'varchar', length: 36 })
  collectorId!: string;

  @Column({ type: 'varchar', length: 10 })
  plasticType!: PlasticType;

  /** Sum of the collector's recorded weights. */
  @Column({ type: 'float' })
  totalKg!: number;

  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  recyclerId!: string | null;

  @Index()
  @Column({ type: 'varchar', length: 12, default: 'OPEN' })
  status!: BatchStatus;

  @Column(dateColumn())
  dispatchedAt!: Date | null;

  // ---- recycler intake ----
  @Column({ type: 'varchar', length: 10, nullable: true })
  verifiedType!: PlasticType | null;

  @Column({ type: 'float', nullable: true })
  receivedKg!: number | null;

  @Column({ type: 'float', nullable: true })
  acceptedKg!: number | null;

  @Column({ type: 'varchar', length: 1, nullable: true })
  qualityGrade!: QualityGrade | null;

  @Column({ type: 'float', nullable: true })
  contaminationPct!: number | null;

  @Column({ type: 'varchar', length: 10, nullable: true })
  decision!: IntakeDecision | null;

  @Column({ type: 'text', nullable: true })
  intakeNotes!: string | null;

  @Column(dateColumn())
  receivedAt!: Date | null;

  // ---- recycling confirmation ----
  @Column({ type: 'float', nullable: true })
  outputKg!: number | null;

  @Column(dateColumn())
  recycledAt!: Date | null;

  @Column({ type: 'boolean', default: false })
  isSample!: boolean;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}

/**
 * Append-only audit trail. The same rows drive the listing timeline, the QR
 * chain of custody and the admin audit log.
 */
@Entity('events')
export class AuditEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column(dateColumn(false))
  at!: Date;

  @Column({ type: 'varchar', length: 16 })
  entityType!: 'listing' | 'batch' | 'user' | 'classification' | 'factor' | 'system';

  @Index()
  @Column({ type: 'varchar', length: 40 })
  entityId!: string;

  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  listingId!: string | null;

  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  batchId!: string | null;

  @Column({ type: 'varchar', length: 36, nullable: true })
  actorId!: string | null;

  @Column({ type: 'varchar', length: 12, nullable: true })
  actorRole!: Role | 'SYSTEM' | null;

  @Column({ type: 'varchar', nullable: true })
  actorName!: string | null;

  @Index()
  @Column({ type: 'varchar', length: 40 })
  action!: string;

  @Column({ type: 'varchar', length: 12, nullable: true })
  fromStatus!: string | null;

  @Column({ type: 'varchar', length: 12, nullable: true })
  toStatus!: string | null;

  @Column({ type: 'text', nullable: true })
  note!: string | null;

  @Column({ type: 'simple-json', nullable: true })
  data!: Record<string, unknown> | null;
}

/** Points ledger. Unique per (listing, reason) so rewards are issued once. */
@Entity('reward_entries')
@Index(['listingId', 'reason'], { unique: true })
export class RewardEntry {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column({ type: 'varchar', length: 36 })
  userId!: string;

  @Column({ type: 'varchar', length: 36 })
  listingId!: string;

  @Column({ type: 'varchar', length: 36, nullable: true })
  batchId!: string | null;

  @Column({ type: 'int' })
  points!: number;

  @Column({ type: 'float' })
  verifiedKg!: number;

  @Column({ type: 'varchar', length: 40 })
  reason!: string;

  @Column({ type: 'text' })
  description!: string;

  @Column(dateColumn(false))
  at!: Date;
}

@Entity('notifications')
export class Notification {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column({ type: 'varchar', length: 36 })
  userId!: string;

  @Column({ type: 'varchar' })
  title!: string;

  @Column({ type: 'text' })
  body!: string;

  @Column({ type: 'varchar', nullable: true })
  link!: string | null;

  @Column(dateColumn())
  readAt!: Date | null;

  @Column(dateColumn(false))
  at!: Date;
}

/** CO2e avoided per kg recycled, with the source shown in the product. */
@Entity('emission_factors')
export class EmissionFactor {
  @PrimaryColumn({ type: 'varchar', length: 10 })
  plasticType!: PlasticType;

  /** null = no sourced factor; the type is excluded from the CO2 estimate. */
  @Column({ type: 'float', nullable: true })
  kgCo2ePerKg!: number | null;

  @Column({ type: 'text' })
  basis!: string;

  @Column({ type: 'varchar' })
  source!: string;

  @Column({ type: 'varchar', nullable: true })
  sourceUrl!: string | null;

  @Column(dateColumn(false))
  updatedAt!: Date;

  @Column({ type: 'varchar', nullable: true })
  updatedBy!: string | null;
}

export const EXCHANGE_ENTITIES = [
  Classification,
  Listing,
  Batch,
  AuditEvent,
  RewardEntry,
  Notification,
  EmissionFactor,
];
