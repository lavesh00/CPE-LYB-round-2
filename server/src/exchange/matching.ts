import { distanceKm, round } from '../common/geo';
import type { PlasticType, UserStatus } from '../common/domain';

/**
 * Deterministic, explainable partner matching. Pure functions only: the same
 * inputs always give the same ranking, and every number in the score can be
 * shown to the user. No model is involved in this decision.
 */

export interface PartnerSnapshot {
  id: string;
  orgName: string;
  areaName: string;
  status: UserStatus;
  lat: number;
  lng: number;
  acceptedTypes: PlasticType[];
  serviceRadiusKm: number;
  capacityKg: number;
  minLotKg: number;
  workingDays: number[];
  isAvailable: boolean;
  /** Collector: kg requested/accepted/scheduled. Recycler: kg awaiting processing. */
  openLoadKg: number;
  /** Jobs completed and jobs declined, from real records. */
  completed: number;
  declined: number;
}

export interface MatchRequest {
  kind: 'collector' | 'recycler';
  plasticType: PlasticType;
  quantityKg: number;
  lat: number;
  lng: number;
  /** Preferred pickup/delivery day. */
  date?: Date;
  excludeIds?: string[];
  /**
   * 'preview' shows recyclers for a single listing: a quantity below the
   * minimum lot is reported as "needs pooling" instead of excluding them.
   */
  mode?: 'strict' | 'preview';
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

export interface MatchExclusion {
  partnerId: string;
  orgName: string;
  distanceKm: number;
  reasons: string[];
}

export interface MatchResult {
  recommended: MatchCandidate | null;
  candidates: MatchCandidate[];
  excluded: MatchExclusion[];
  weights: MatchWeights;
}

export interface MatchWeights {
  distance: number;
  capacity: number;
  reliability: number;
  availability: number;
}

export const DEFAULT_WEIGHTS: MatchWeights = { distance: 50, capacity: 20, reliability: 20, availability: 10 };

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Laplace-smoothed completion rate: a new partner starts at 50%. */
export const reliability = (completed: number, declined: number) => (completed + 1) / (completed + declined + 2);

export function rankPartners(
  req: MatchRequest,
  partners: PartnerSnapshot[],
  weights: MatchWeights = DEFAULT_WEIGHTS,
): MatchResult {
  const candidates: MatchCandidate[] = [];
  const excluded: MatchExclusion[] = [];
  const day = req.date ? req.date.getDay() : undefined;
  const qty = req.quantityKg;

  for (const p of partners) {
    const d = round(distanceKm(req, p), 1);
    const free = Math.max(0, p.capacityKg - p.openLoadKg);
    const reasons: string[] = [];

    if (p.status === 'PENDING') reasons.push('Awaiting platform verification');
    if (p.status === 'SUSPENDED') reasons.push('Suspended by platform admin');
    if (!p.isAvailable) reasons.push('Marked as unavailable');
    if (req.excludeIds?.includes(p.id)) reasons.push('Already declined this listing');
    if (!p.acceptedTypes.includes(req.plasticType)) reasons.push(`Does not accept ${req.plasticType}`);
    if (d > p.serviceRadiusKm) reasons.push(`${d} km away, outside its ${p.serviceRadiusKm} km service area`);
    if (free < qty) {
      reasons.push(
        req.kind === 'collector'
          ? `Only ${round(free, 0)} kg of pickup capacity free (needs ${round(qty, 0)} kg)`
          : `Only ${round(free, 0)} kg of intake capacity free (needs ${round(qty, 0)} kg)`,
      );
    }
    const belowLot = req.kind === 'recycler' && qty < p.minLotKg;
    if (belowLot && req.mode !== 'preview') {
      reasons.push(`Batch of ${round(qty, 0)} kg is below its ${p.minLotKg} kg minimum lot`);
    }

    if (reasons.length > 0) {
      excluded.push({ partnerId: p.id, orgName: p.orgName, distanceKm: d, reasons });
      continue;
    }

    const rel = reliability(p.completed, p.declined);
    const worksOnDate = day === undefined ? true : p.workingDays.includes(day);
    const headroom = p.capacityKg > 0 ? Math.min(1, Math.max(0, (free - qty) / p.capacityKg)) : 0;
    const breakdown = {
      distance: round(weights.distance * (1 - d / p.serviceRadiusKm), 1),
      capacity: round(weights.capacity * headroom, 1),
      reliability: round(weights.reliability * rel, 1),
      availability: worksOnDate ? weights.availability : 0,
    };
    const score = round(breakdown.distance + breakdown.capacity + breakdown.reliability + breakdown.availability, 1);
    const materialFit = `Accepts ${req.plasticType}`;
    const quantityFit = belowLot
      ? `Needs pooling: ${round(qty, 0)} of ${p.minLotKg} kg minimum lot`
      : `${round(free, 0)} kg free, ${round(qty, 0)} kg needed`;
    const dayText =
      day === undefined ? '' : worksOnDate ? `, works on ${DAYS[day]}` : `, does not usually work on ${DAYS[day]}`;

    candidates.push({
      partnerId: p.id,
      orgName: p.orgName,
      areaName: p.areaName,
      score,
      distanceKm: d,
      serviceRadiusKm: p.serviceRadiusKm,
      freeCapacityKg: round(free, 0),
      reliabilityPct: Math.round(rel * 100),
      worksOnDate,
      breakdown,
      materialFit,
      quantityFit,
      needsPooling: belowLot,
      explanation:
        `${materialFit}; ${d} km away within its ${p.serviceRadiusKm} km area; ` +
        `${quantityFit}; ${Math.round(rel * 100)}% completion record${dayText}.`,
    });
  }

  candidates.sort((a, b) => b.score - a.score || a.distanceKm - b.distanceKm || a.partnerId.localeCompare(b.partnerId));
  excluded.sort((a, b) => a.distanceKm - b.distanceKm);
  const recommended = candidates.find((c) => !c.needsPooling) ?? null;
  return { recommended, candidates, excluded, weights };
}
