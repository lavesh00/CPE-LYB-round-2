import { PLASTIC_TYPES, PlasticType } from '../common/domain';
import { round } from '../common/geo';
import type { Batch, Classification, EmissionFactor, Listing } from '../exchange/entities';
import { reliability } from '../exchange/matching';

/**
 * Every impact number is derived here from listings and batches. Nothing is
 * stored, so the dashboard cannot drift from the records it summarises.
 *
 * Definitions
 *  - collected kg: collector's recorded weight (listing.actualKg), dated by collection
 *  - verified kg: the share of a batch the recycler accepted at intake, for batches confirmed RECYCLED
 *  - recycled output kg: share of the recycler's reported output
 *  - CO2e avoided: verified kg x factor for the recycler-verified type
 *  - pending kg: collected but not yet recycled or rejected
 */

export interface ImpactFilters {
  from?: Date;
  to?: Date;
  plasticType?: PlasticType;
  areaId?: string;
  includeSample: boolean;
}

export interface ImpactInput {
  listings: Listing[];
  batches: Batch[];
  classifications: Classification[];
  factors: EmissionFactor[];
  areaNames: Map<string, string>;
  orgNames: Map<string, string>;
  declines: Map<string, number>;
  filters: ImpactFilters;
}

const inRange = (d: Date | null | undefined, f: ImpactFilters) => {
  if (!d) return false;
  const t = new Date(d).getTime();
  if (f.from && t < f.from.getTime()) return false;
  if (f.to && t > f.to.getTime()) return false;
  return true;
};
const monthKey = (d: Date) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`;
};
const add = <K>(m: Map<K, number>, k: K, v: number) => m.set(k, (m.get(k) ?? 0) + v);

export function computeImpact(input: ImpactInput) {
  const f = input.filters;
  const listings = input.listings.filter(
    (l) =>
      (f.includeSample || !l.isSample) &&
      (!f.plasticType || l.plasticType === f.plasticType) &&
      (!f.areaId || l.areaId === f.areaId),
  );
  const batchById = new Map(input.batches.map((b) => [b.id, b]));
  const clsById = new Map(input.classifications.map((c) => [c.id, c]));
  const factor = new Map(input.factors.map((x) => [x.plasticType, x]));

  const t = {
    listedKg: 0,
    awaitingPickupKg: 0,
    collectedKg: 0,
    pendingKg: 0,
    verifiedKg: 0,
    recycledOutputKg: 0,
    rejectedKg: 0,
    listings: 0,
    pickups: 0,
    batchesRecycled: 0,
  };
  const typeCollected = new Map<string, number>();
  const typeVerified = new Map<string, number>();
  const typeOutput = new Map<string, number>();
  const typePending = new Map<string, number>();
  const areaCollected = new Map<string, number>();
  const areaVerified = new Map<string, number>();
  const areaCo2 = new Map<string, number>();
  const monthCollected = new Map<string, number>();
  const monthVerified = new Map<string, number>();
  const monthCo2 = new Map<string, number>();
  const recycledBatchIds = new Set<string>();

  // collector stats
  const col = new Map<string, { pickups: number; kg: number; variance: number[]; hours: number[] }>();

  for (const l of listings) {
    if (inRange(l.createdAt, f) && l.status !== 'CANCELLED') {
      t.listedKg += l.estimatedKg;
      t.listings += 1;
    }
    if (['LISTED', 'REQUESTED', 'ACCEPTED', 'SCHEDULED'].includes(l.status)) t.awaitingPickupKg += l.estimatedKg;

    const b = l.batchId ? batchById.get(l.batchId) : undefined;
    if (l.actualKg !== null && inRange(l.collectedAt, f)) {
      t.collectedKg += l.actualKg;
      t.pickups += 1;
      add(typeCollected, l.plasticType, l.actualKg);
      add(areaCollected, l.areaId, l.actualKg);
      add(monthCollected, monthKey(l.collectedAt!), l.actualKg);
      if (l.collectorId) {
        const s = col.get(l.collectorId) ?? { pickups: 0, kg: 0, variance: [], hours: [] };
        s.pickups += 1;
        s.kg += l.actualKg;
        if (l.weightVariancePct !== null) s.variance.push(Math.abs(l.weightVariancePct));
        if (l.requestedAt) s.hours.push((+new Date(l.collectedAt!) - +new Date(l.requestedAt)) / 3600_000);
        col.set(l.collectorId, s);
      }
      const closed = b && (b.status === 'RECYCLED' || b.status === 'REJECTED');
      if (!closed) {
        t.pendingKg += l.actualKg;
        add(typePending, l.plasticType, l.actualKg);
      }
    }

    if (b && l.actualKg !== null && b.totalKg > 0) {
      const share = l.actualKg / b.totalKg;
      if (b.status === 'RECYCLED' && inRange(b.recycledAt, f)) {
        const vType = (b.verifiedType ?? b.plasticType) as PlasticType;
        const vKg = (b.acceptedKg ?? 0) * share;
        const out = (b.outputKg ?? 0) * share;
        const fac = factor.get(vType)?.kgCo2ePerKg ?? null;
        const co2 = fac === null ? 0 : vKg * fac;
        t.verifiedKg += vKg;
        t.recycledOutputKg += out;
        add(typeVerified, vType, vKg);
        add(typeOutput, vType, out);
        add(areaVerified, l.areaId, vKg);
        add(areaCo2, l.areaId, co2);
        add(monthVerified, monthKey(b.recycledAt!), vKg);
        add(monthCo2, monthKey(b.recycledAt!), co2);
        recycledBatchIds.add(b.id);
      }
      if (b.receivedAt && inRange(b.receivedAt, f)) {
        if (b.status === 'REJECTED') t.rejectedKg += (b.receivedKg ?? 0) * share;
        else t.rejectedKg += Math.max(0, (b.receivedKg ?? 0) - (b.acceptedKg ?? 0)) * share;
      }
    }
  }
  t.batchesRecycled = recycledBatchIds.size;

  // CO2 by type with disclosed factors
  const co2ByType = PLASTIC_TYPES.map((type) => {
    const fx = factor.get(type);
    const kg = typeVerified.get(type) ?? 0;
    const fac = fx?.kgCo2ePerKg ?? null;
    return {
      plasticType: type,
      verifiedKg: round(kg, 1),
      factor: fac,
      co2eKg: fac === null ? null : round(kg * fac, 1),
      included: fac !== null,
      source: fx?.source ?? null,
    };
  });
  const co2Total = co2ByType.reduce((s, r) => s + (r.co2eKg ?? 0), 0);
  const excludedKg = co2ByType.filter((r) => !r.included).reduce((s, r) => s + r.verifiedKg, 0);

  // Months: continuous range between first and last data point
  const months = [...new Set([...monthCollected.keys(), ...monthVerified.keys()])].sort();
  const monthly: { month: string; collectedKg: number; verifiedKg: number; co2eKg: number }[] = [];
  if (months.length) {
    const [y0, m0] = months[0].split('-').map(Number);
    const [y1, m1] = months[months.length - 1].split('-').map(Number);
    for (let y = y0, m = m0; y < y1 || (y === y1 && m <= m1); m === 12 ? (y++, (m = 1)) : m++) {
      const k = `${y}-${String(m).padStart(2, '0')}`;
      monthly.push({
        month: k,
        collectedKg: round(monthCollected.get(k) ?? 0, 1),
        verifiedKg: round(monthVerified.get(k) ?? 0, 1),
        co2eKg: round(monthCo2.get(k) ?? 0, 1),
      });
    }
  }

  // Recycler performance from batches
  const rec = new Map<
    string,
    {
      batches: number;
      receivedKg: number;
      acceptedKg: number;
      outputKg: number;
      rejected: number;
      mismatches: number;
      days: number[];
    }
  >();
  const scopedBatchIds = new Set(listings.map((l) => l.batchId).filter(Boolean) as string[]);
  for (const b of input.batches) {
    if (!scopedBatchIds.has(b.id) || !b.recyclerId || !b.receivedAt || !inRange(b.receivedAt, f)) continue;
    const s = rec.get(b.recyclerId) ?? {
      batches: 0,
      receivedKg: 0,
      acceptedKg: 0,
      outputKg: 0,
      rejected: 0,
      mismatches: 0,
      days: [],
    };
    s.batches += 1;
    s.receivedKg += b.receivedKg ?? 0;
    s.acceptedKg += b.acceptedKg ?? 0;
    s.outputKg += b.outputKg ?? 0;
    if (b.status === 'REJECTED') s.rejected += 1;
    if (b.verifiedType && b.verifiedType !== b.plasticType) s.mismatches += 1;
    if (b.recycledAt && b.dispatchedAt) s.days.push((+new Date(b.recycledAt) - +new Date(b.dispatchedAt)) / 86400_000);
    rec.set(b.recyclerId, s);
  }
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

  // AI accuracy: model answer vs recycler verification
  const ai = new Map<string, { verified: number; aiAgreed: number; finalAgreed: number }>();
  const bands = new Map<string, { verified: number; aiAgreed: number }>();
  let aiLive = 0;
  for (const l of listings) {
    const b = l.batchId ? batchById.get(l.batchId) : undefined;
    const c = l.classificationId ? clsById.get(l.classificationId) : undefined;
    if (!b?.verifiedType || !c || c.status !== 'OK' || !c.aiType) continue;
    if (!c.isSample) aiLive += 1;
    const r = ai.get(b.verifiedType) ?? { verified: 0, aiAgreed: 0, finalAgreed: 0 };
    r.verified += 1;
    if (c.aiType === b.verifiedType) r.aiAgreed += 1;
    if (l.plasticType === b.verifiedType) r.finalAgreed += 1;
    ai.set(b.verifiedType, r);
    const band =
      (c.aiConfidence ?? 0) >= 0.8
        ? 'HIGH (>= 0.80)'
        : (c.aiConfidence ?? 0) >= 0.6
          ? 'MEDIUM (0.60-0.79)'
          : 'LOW (< 0.60)';
    const bb = bands.get(band) ?? { verified: 0, aiAgreed: 0 };
    bb.verified += 1;
    if (c.aiType === b.verifiedType) bb.aiAgreed += 1;
    bands.set(band, bb);
  }
  const aiTotal = [...ai.values()].reduce((s, r) => s + r.verified, 0);
  const aiAgree = [...ai.values()].reduce((s, r) => s + r.aiAgreed, 0);
  const finalAgree = [...ai.values()].reduce((s, r) => s + r.finalAgreed, 0);

  const verifiedTotal = t.verifiedKg;
  return {
    filters: {
      from: f.from ?? null,
      to: f.to ?? null,
      plasticType: f.plasticType ?? null,
      areaId: f.areaId ?? null,
      includeSample: f.includeSample,
    },
    totals: {
      listedKg: round(t.listedKg, 1),
      awaitingPickupKg: round(t.awaitingPickupKg, 1),
      collectedKg: round(t.collectedKg, 1),
      pendingKg: round(t.pendingKg, 1),
      verifiedKg: round(t.verifiedKg, 1),
      recycledOutputKg: round(t.recycledOutputKg, 1),
      rejectedKg: round(t.rejectedKg, 1),
      conversionPct: t.collectedKg > 0 ? round((t.verifiedKg / t.collectedKg) * 100, 1) : null,
      listings: t.listings,
      pickups: t.pickups,
      batchesRecycled: t.batchesRecycled,
    },
    co2: {
      totalKg: round(co2Total, 1),
      byType: co2ByType,
      excludedKg: round(excludedKg, 1),
      formula:
        'CO2e avoided = sum over plastic types of (recycler-verified kg x avoided-emission factor for that type)',
      note:
        'Factors are avoided emissions of recycling versus landfilling. Types without a sourced factor are excluded, not estimated. ' +
        'Verified kg is the weight the recycler accepted into processing for batches confirmed as recycled.',
    },
    byType: PLASTIC_TYPES.map((type) => ({
      plasticType: type,
      collectedKg: round(typeCollected.get(type) ?? 0, 1),
      verifiedKg: round(typeVerified.get(type) ?? 0, 1),
      recycledOutputKg: round(typeOutput.get(type) ?? 0, 1),
      pendingKg: round(typePending.get(type) ?? 0, 1),
    })).filter((r) => r.collectedKg || r.verifiedKg || r.pendingKg),
    byArea: [...new Set([...areaCollected.keys(), ...areaVerified.keys()])]
      .map((id) => ({
        areaId: id,
        areaName: input.areaNames.get(id) ?? id,
        collectedKg: round(areaCollected.get(id) ?? 0, 1),
        verifiedKg: round(areaVerified.get(id) ?? 0, 1),
        co2eKg: round(areaCo2.get(id) ?? 0, 1),
      }))
      .sort((a, b) => b.verifiedKg - a.verifiedKg || b.collectedKg - a.collectedKg),
    monthly,
    funnel: [
      { stage: 'Listed', kg: round(t.listedKg, 1) },
      { stage: 'Collected', kg: round(t.collectedKg, 1) },
      { stage: 'Verified at recycler', kg: round(verifiedTotal, 1) },
      { stage: 'Recycled output', kg: round(t.recycledOutputKg, 1) },
    ],
    collectors: [...col.entries()]
      .map(([id, s]) => ({
        id,
        name: input.orgNames.get(id) ?? id,
        pickups: s.pickups,
        collectedKg: round(s.kg, 1),
        declined: input.declines.get(id) ?? 0,
        avgVariancePct: s.variance.length ? round(avg(s.variance)!, 1) : null,
        avgHoursToCollect: s.hours.length ? round(avg(s.hours)!, 0) : null,
        reliabilityPct: Math.round(reliability(s.pickups, input.declines.get(id) ?? 0) * 100),
      }))
      .sort((a, b) => b.collectedKg - a.collectedKg),
    recyclers: [...rec.entries()]
      .map(([id, s]) => ({
        id,
        name: input.orgNames.get(id) ?? id,
        batches: s.batches,
        receivedKg: round(s.receivedKg, 1),
        acceptedKg: round(s.acceptedKg, 1),
        outputKg: round(s.outputKg, 1),
        yieldPct: s.acceptedKg > 0 ? round((s.outputKg / s.acceptedKg) * 100, 1) : null,
        rejected: s.rejected,
        mismatches: s.mismatches,
        avgDaysToRecycle: s.days.length ? round(avg(s.days)!, 1) : null,
      }))
      .sort((a, b) => b.outputKg - a.outputKg),
    aiAccuracy: {
      verifiedSamples: aiTotal,
      liveSamples: aiLive,
      aiAgreementPct: aiTotal ? round((aiAgree / aiTotal) * 100, 1) : null,
      finalAgreementPct: aiTotal ? round((finalAgree / aiTotal) * 100, 1) : null,
      byType: [...ai.entries()].map(([type, r]) => ({
        plasticType: type,
        verified: r.verified,
        aiAgreed: r.aiAgreed,
        finalAgreed: r.finalAgreed,
      })),
      byBand: [...bands.entries()].map(([band, r]) => ({ band, verified: r.verified, aiAgreed: r.aiAgreed })),
      note: 'Ground truth is the recycler\'s intake verification. "AI" compares the model\'s answer; "final" compares the type after human review.',
    },
  };
}
export type ImpactReport = ReturnType<typeof computeImpact>;
