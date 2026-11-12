import { computeImpact } from './impact.calc';
import type { Batch, EmissionFactor, Listing } from '../exchange/entities';

const L = (o: Partial<Listing>): Listing =>
  ({
    id: 'l',
    code: 'L',
    generatorId: 'g',
    classificationId: null,
    plasticType: 'PET',
    estimatedKg: 50,
    actualKg: null,
    weightVariancePct: null,
    areaId: 'powai',
    lat: 0,
    lng: 0,
    address: '',
    status: 'LISTED',
    collectorId: 'c',
    declinedCollectorIds: [],
    requestedAt: null,
    collectedAt: null,
    batchId: null,
    isSample: false,
    createdAt: new Date('2026-10-01'),
    ...o,
  }) as Listing;

const factors = [
  { plasticType: 'PET', kgCo2ePerKg: 1.29 },
  { plasticType: 'PP', kgCo2ePerKg: null },
] as EmissionFactor[];

describe('computeImpact', () => {
  const batch = {
    id: 'b1',
    plasticType: 'PET',
    totalKg: 100,
    status: 'RECYCLED',
    verifiedType: 'PET',
    receivedKg: 98,
    acceptedKg: 90,
    outputKg: 81,
    recycledAt: new Date('2026-10-10'),
    receivedAt: new Date('2026-10-08'),
    dispatchedAt: new Date('2026-10-07'),
    recyclerId: 'r',
  } as Batch;
  const listings = [
    L({ id: 'a', actualKg: 60, collectedAt: new Date('2026-10-05'), batchId: 'b1', status: 'RECYCLED' }),
    L({
      id: 'b',
      actualKg: 40,
      collectedAt: new Date('2026-10-05'),
      batchId: 'b1',
      status: 'RECYCLED',
      areaId: 'kurla',
    }),
    L({ id: 'c', plasticType: 'PP', actualKg: 30, collectedAt: new Date('2026-10-06'), status: 'COLLECTED' }),
    L({ id: 'd', estimatedKg: 20, status: 'LISTED' }),
  ];
  const r = computeImpact({
    listings,
    batches: [batch],
    classifications: [],
    factors,
    areaNames: new Map([
      ['powai', 'Powai'],
      ['kurla', 'Kurla'],
    ]),
    orgNames: new Map(),
    declines: new Map(),
    filters: { includeSample: true },
  });

  it('separates collected, verified, recycled and pending kilograms', () => {
    expect(r.totals.collectedKg).toBe(130);
    expect(r.totals.verifiedKg).toBe(90);
    expect(r.totals.recycledOutputKg).toBe(81);
    expect(r.totals.pendingKg).toBe(30);
    expect(r.totals.awaitingPickupKg).toBe(20);
    expect(r.totals.rejectedKg).toBe(8);
    expect(r.totals.conversionPct).toBeCloseTo((90 / 130) * 100, 1);
  });

  it('computes CO2 only from sourced factors and discloses exclusions', () => {
    expect(r.co2.totalKg).toBeCloseTo(90 * 1.29, 1);
    expect(r.co2.byType.find((x) => x.plasticType === 'PP')?.included).toBe(false);
  });

  it('splits a pooled batch across areas by collected weight', () => {
    const powai = r.byArea.find((a) => a.areaId === 'powai')!;
    const kurla = r.byArea.find((a) => a.areaId === 'kurla')!;
    expect(powai.verifiedKg).toBe(54);
    expect(kurla.verifiedKg).toBe(36);
  });

  it('respects date filters', () => {
    const later = computeImpact({
      listings,
      batches: [batch],
      classifications: [],
      factors,
      areaNames: new Map(),
      orgNames: new Map(),
      declines: new Map(),
      filters: { includeSample: true, from: new Date('2026-10-09') },
    });
    expect(later.totals.collectedKg).toBe(0);
    expect(later.totals.verifiedKg).toBe(90);
  });
});
