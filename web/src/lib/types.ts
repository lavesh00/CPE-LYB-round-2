export type Role = 'GENERATOR' | 'COLLECTOR' | 'RECYCLER' | 'ADMIN';
export type PlasticType = 'PET' | 'HDPE' | 'PVC' | 'LDPE' | 'PP' | 'PS' | 'OTHER';
export const PLASTIC_TYPES: PlasticType[] = ['PET', 'HDPE', 'PVC', 'LDPE', 'PP', 'PS', 'OTHER'];
export type ListingStatus =
  | 'LISTED' | 'REQUESTED' | 'ACCEPTED' | 'SCHEDULED' | 'COLLECTED' | 'IN_TRANSIT' | 'RECEIVED' | 'RECYCLED' | 'REJECTED' | 'CANCELLED';
export type BatchStatus = 'OPEN' | 'DISPATCHED' | 'RECEIVED' | 'RECYCLED' | 'REJECTED';

export interface PartnerProfile {
  acceptedTypes: PlasticType[];
  serviceRadiusKm: number;
  capacityKg: number;
  minLotKg: number;
  workingDays: number[];
  isAvailable: boolean;
}

export interface User {
  id: string;
  email: string;
  displayName: string;
  orgName: string;
  orgType: string;
  role: Role;
  status: 'ACTIVE' | 'PENDING' | 'SUSPENDED';
  areaId: string;
  address: string;
  lat: number;
  lng: number;
  phone: string | null;
  isSample: boolean;
  createdAt: string;
  profile: PartnerProfile | null;
}

export interface Area {
  id: string;
  name: string;
  city: string;
  lat: number;
  lng: number;
}

export interface Classification {
  id: string;
  status: 'OK' | 'UNAVAILABLE' | 'INVALID';
  error_code: string | null;
  provider: string;
  model: string | null;
  plastic_type: PlasticType | 'UNKNOWN' | null;
  confidence: number | null;
  confidence_band: 'HIGH' | 'MEDIUM' | 'LOW' | null;
  visual_observations: string[];
  classification_reason: string | null;
  mixed_materials: boolean;
  contamination_visible: boolean;
  review_required: boolean;
  review_reasons: string[];
  confirmed_type: PlasticType | null;
  confirmed_by: 'AI_ACCEPTED' | 'HUMAN_CONFIRMED' | 'HUMAN_OVERRIDE' | 'MANUAL' | null;
  cached: boolean;
  latency_ms: number | null;
  has_image: boolean;
  is_sample: boolean;
  created_at: string;
}

export interface ListingSummary {
  id: string;
  code: string;
  status: ListingStatus;
  plasticType: PlasticType;
  estimatedKg: number;
  actualKg: number | null;
  weightVariancePct: number | null;
  areaId: string;
  areaName: string;
  lat: number;
  lng: number;
  pickupFrom: string;
  pickupTo: string;
  scheduledFor: string | null;
  requestedAt: string | null;
  collectedAt: string | null;
  createdAt: string;
  updatedAt: string;
  generator: { id: string; orgName: string; orgType: string } | null;
  collector: { id: string; orgName: string } | null;
  batchId: string | null;
  batchCode: string | null;
  classificationId: string | null;
  aiType: string | null;
  aiConfidence: number | null;
  confirmedBy: string | null;
  exceptions: string[];
  isSample: boolean;
}

export interface AuditEvent {
  id: string;
  at: string;
  entityType: string;
  entityId: string;
  listingId: string | null;
  batchId: string | null;
  actorRole: string | null;
  actorName: string | null;
  action: string;
  fromStatus: string | null;
  toStatus: string | null;
  note: string | null;
  data: Record<string, unknown> | null;
}

export type ListingAction = 'request' | 'claim' | 'accept' | 'decline' | 'schedule' | 'collect' | 'cancel';
export type BatchAction = 'dispatch' | 'receive' | 'reject' | 'recycle';

export interface ListingDetail extends ListingSummary {
  notes: string | null;
  address: string | null;
  classification: Classification | null;
  batch: {
    id: string; code: string; status: BatchStatus; qrToken: string; totalKg: number; recyclerName: string | null;
    verifiedType: PlasticType | null; receivedKg: number | null; acceptedKg: number | null; qualityGrade: string | null;
    decision: string | null; outputKg: number | null;
  } | null;
  timeline: AuditEvent[];
  allowedActions: ListingAction[];
}

export interface MatchCandidate {
  partnerId: string;
  orgName: string;
  areaName: string;
  score: number;
  distanceKm: number;
  serviceRadiusKm: number;
  freeCapacityKg: number;
  reliabilityPct: number;
  worksOnDate: boolean;
  breakdown: { distance: number; capacity: number; reliability: number; availability: number };
  materialFit: string;
  quantityFit: string;
  needsPooling: boolean;
  explanation: string;
}
export interface MatchResult {
  recommended: MatchCandidate | null;
  candidates: MatchCandidate[];
  excluded: { partnerId: string; orgName: string; distanceKm: number; reasons: string[] }[];
  weights: { distance: number; capacity: number; reliability: number; availability: number };
}

export interface BatchSummary {
  id: string;
  code: string;
  status: BatchStatus;
  plasticType: PlasticType;
  totalKg: number;
  listingCount: number;
  collector: { id: string; orgName: string } | null;
  recycler: { id: string; orgName: string } | null;
  dispatchedAt: string | null;
  verifiedType: PlasticType | null;
  receivedKg: number | null;
  acceptedKg: number | null;
  qualityGrade: string | null;
  contaminationPct: number | null;
  decision: string | null;
  intakeNotes: string | null;
  receivedAt: string | null;
  outputKg: number | null;
  recycledAt: string | null;
  createdAt: string;
  updatedAt: string;
  exceptions: string[];
  isSample: boolean;
}
export interface BatchDetail extends BatchSummary {
  qrToken: string;
  listings: ListingSummary[];
  custody: AuditEvent[];
  allowedActions: BatchAction[];
}

export interface Notification {
  id: string;
  title: string;
  body: string;
  link: string | null;
  readAt: string | null;
  at: string;
}

export interface EmissionFactor {
  plasticType: PlasticType;
  kgCo2ePerKg: number | null;
  basis: string;
  source: string;
  sourceUrl: string | null;
  updatedAt: string;
  updatedBy: string | null;
}

export interface ImpactReport {
  scope: Role;
  totals: {
    listedKg: number; awaitingPickupKg: number; collectedKg: number; pendingKg: number; verifiedKg: number;
    recycledOutputKg: number; rejectedKg: number; conversionPct: number | null; listings: number; pickups: number; batchesRecycled: number;
  };
  co2: {
    totalKg: number;
    byType: { plasticType: PlasticType; verifiedKg: number; factor: number | null; co2eKg: number | null; included: boolean; source: string | null }[];
    excludedKg: number;
    formula: string;
    note: string;
  };
  byType: { plasticType: PlasticType; collectedKg: number; verifiedKg: number; recycledOutputKg: number; pendingKg: number }[];
  byArea: { areaId: string; areaName: string; collectedKg: number; verifiedKg: number; co2eKg: number }[];
  monthly: { month: string; collectedKg: number; verifiedKg: number; co2eKg: number }[];
  funnel: { stage: string; kg: number }[];
  collectors: { id: string; name: string; pickups: number; collectedKg: number; declined: number; avgVariancePct: number | null; avgHoursToCollect: number | null; reliabilityPct: number }[];
  recyclers: { id: string; name: string; batches: number; receivedKg: number; acceptedKg: number; outputKg: number; yieldPct: number | null; rejected: number; mismatches: number; avgDaysToRecycle: number | null }[];
  aiAccuracy: {
    verifiedSamples: number; liveSamples: number; aiAgreementPct: number | null; finalAgreementPct: number | null;
    byType: { plasticType: string; verified: number; aiAgreed: number; finalAgreed: number }[];
    byBand: { band: string; verified: number; aiAgreed: number }[];
    note: string;
  };
  factors: EmissionFactor[];
  generatedAt: string;
}
