/**
 * Shared vocabulary for the whole platform. Every enum lives here so the
 * server, the seed data and the tests agree on spelling.
 */

export const ROLES = ['GENERATOR', 'COLLECTOR', 'RECYCLER', 'ADMIN'] as const;
export type Role = (typeof ROLES)[number];
export const SELF_REGISTER_ROLES: Role[] = ['GENERATOR', 'COLLECTOR', 'RECYCLER'];

export const USER_STATUSES = ['ACTIVE', 'PENDING', 'SUSPENDED'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

/** Plastic categories a listing can carry (resin identification codes 1-7). */
export const PLASTIC_TYPES = ['PET', 'HDPE', 'PVC', 'LDPE', 'PP', 'PS', 'OTHER'] as const;
export type PlasticType = (typeof PLASTIC_TYPES)[number];

/** What the vision model may answer: the seven types plus "I can't tell". */
export const AI_TYPES = [...PLASTIC_TYPES, 'UNKNOWN'] as const;
export type AiType = (typeof AI_TYPES)[number];

export const RESIN_CODE: Record<PlasticType, number> = {
  PET: 1,
  HDPE: 2,
  PVC: 3,
  LDPE: 4,
  PP: 5,
  PS: 6,
  OTHER: 7,
};

export const LISTING_STATUSES = [
  'LISTED',
  'REQUESTED',
  'ACCEPTED',
  'SCHEDULED',
  'COLLECTED',
  'IN_TRANSIT',
  'RECEIVED',
  'RECYCLED',
  'REJECTED',
  'CANCELLED',
] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];

export const BATCH_STATUSES = ['OPEN', 'DISPATCHED', 'RECEIVED', 'RECYCLED', 'REJECTED'] as const;
export type BatchStatus = (typeof BATCH_STATUSES)[number];

export const QUALITY_GRADES = ['A', 'B', 'C'] as const;
export type QualityGrade = (typeof QUALITY_GRADES)[number];

export const INTAKE_DECISIONS = ['ACCEPTED', 'PARTIAL', 'REJECTED'] as const;
export type IntakeDecision = (typeof INTAKE_DECISIONS)[number];

export const CONFIRMED_BY = ['AI_ACCEPTED', 'HUMAN_CONFIRMED', 'HUMAN_OVERRIDE', 'MANUAL'] as const;
export type ConfirmedBy = (typeof CONFIRMED_BY)[number];

export const ORG_TYPES: Record<Exclude<Role, 'ADMIN'>, string[]> = {
  GENERATOR: ['Housing society', 'College / school', 'Office', 'Small business', 'Individual'],
  COLLECTOR: ['Collection agency', 'Independent collector', 'Collection partner'],
  RECYCLER: ['Recycling company', 'Processing facility', 'Recycling partner'],
};

/** The identity attached to every authenticated request. */
export interface Actor {
  id: string;
  role: Role;
  email: string;
  displayName: string;
  orgName: string;
}
