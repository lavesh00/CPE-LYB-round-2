import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  OneToOne,
  PrimaryColumn,
  PrimaryGeneratedColumn,
  Relation,
} from 'typeorm';
import type { PlasticType, Role, UserStatus } from '../common/domain';

/** Service areas. Real place names, used only to group fictional records. */
@Entity('areas')
export class Area {
  @PrimaryColumn({ type: 'varchar', length: 40 })
  id!: string;

  @Column({ type: 'varchar' })
  name!: string;

  @Column({ type: 'varchar' })
  city!: string;

  @Column({ type: 'float' })
  lat!: number;

  @Column({ type: 'float' })
  lng!: number;
}

/**
 * One table for every role. Generators, collectors and recyclers differ only
 * in their partner profile, so they are not split into separate tables.
 */
@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index({ unique: true })
  @Column({ type: 'varchar' })
  email!: string;

  @Column({ type: 'varchar' })
  passwordHash!: string;

  /** Contact person. */
  @Column({ type: 'varchar' })
  displayName!: string;

  @Column({ type: 'varchar' })
  orgName!: string;

  @Column({ type: 'varchar' })
  orgType!: string;

  @Index()
  @Column({ type: 'varchar', length: 12 })
  role!: Role;

  @Column({ type: 'varchar', length: 12, default: 'ACTIVE' })
  status!: UserStatus;

  @Column({ type: 'varchar', length: 40 })
  areaId!: string;

  @Column({ type: 'varchar' })
  address!: string;

  @Column({ type: 'float' })
  lat!: number;

  @Column({ type: 'float' })
  lng!: number;

  @Column({ type: 'varchar', nullable: true })
  phone!: string | null;

  /** Bumped on logout or password change; invalidates every issued token. */
  @Column({ type: 'int', default: 0 })
  tokenVersion!: number;

  /** True for the fictional demonstration dataset. */
  @Column({ type: 'boolean', default: false })
  isSample!: boolean;

  @CreateDateColumn()
  createdAt!: Date;

  @OneToOne(() => PartnerProfile, (p) => p.user)
  profile?: Relation<PartnerProfile>;
}

/** What the matching engine needs to know about a collector or recycler. */
@Entity('partner_profiles')
export class PartnerProfile {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  userId!: string;

  @OneToOne(() => User, (u) => u.profile, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user?: Relation<User>;

  @Column({ type: 'simple-json' })
  acceptedTypes!: PlasticType[];

  @Column({ type: 'float' })
  serviceRadiusKm!: number;

  /**
   * Collector: maximum open workload (kg requested/accepted/scheduled but not
   * yet collected). Recycler: maximum stock awaiting processing.
   */
  @Column({ type: 'float' })
  capacityKg!: number;

  /** Recyclers only: smallest batch they will accept. */
  @Column({ type: 'float', default: 0 })
  minLotKg!: number;

  /** 0 = Sunday ... 6 = Saturday */
  @Column({ type: 'simple-json' })
  workingDays!: number[];

  @Column({ type: 'boolean', default: true })
  isAvailable!: boolean;
}
