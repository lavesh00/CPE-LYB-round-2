import { PartnerSnapshot, rankPartners, reliability } from './matching';

const base: PartnerSnapshot = {
  id: 'a',
  orgName: 'Near Co',
  areaName: 'Powai',
  status: 'ACTIVE',
  lat: 19.12,
  lng: 72.9,
  acceptedTypes: ['PET', 'HDPE'],
  serviceRadiusKm: 10,
  capacityKg: 500,
  minLotKg: 0,
  workingDays: [1, 2, 3, 4, 5],
  isAvailable: true,
  openLoadKg: 0,
  completed: 0,
  declined: 0,
};
const req = { kind: 'collector' as const, plasticType: 'PET' as const, quantityKg: 100, lat: 19.12, lng: 72.9 };

describe('rankPartners', () => {
  it('excludes partners with a readable reason for every hard filter', () => {
    const partners: PartnerSnapshot[] = [
      { ...base, id: 'type', acceptedTypes: ['PP'] },
      { ...base, id: 'far', lat: 19.5 },
      { ...base, id: 'busy', openLoadKg: 450 },
      { ...base, id: 'off', isAvailable: false },
      { ...base, id: 'pending', status: 'PENDING' },
      { ...base, id: 'declined' },
    ];
    const r = rankPartners(req, partners);
    const reasons = Object.fromEntries(r.excluded.map((e) => [e.partnerId, e.reasons.join(' | ')]));
    expect(reasons.type).toContain('Does not accept PET');
    expect(reasons.far).toContain('outside its 10 km service area');
    expect(reasons.busy).toContain('Only 50 kg of pickup capacity free');
    expect(reasons.off).toContain('Marked as unavailable');
    expect(reasons.pending).toContain('Awaiting platform verification');
    expect(r.candidates.map((c) => c.partnerId)).toEqual(['declined']);
  });

  it('honours previously declined collectors', () => {
    const r = rankPartners({ ...req, excludeIds: ['a'] }, [base]);
    expect(r.candidates).toHaveLength(0);
    expect(r.excluded[0].reasons).toContain('Already declined this listing');
  });

  it('ranks closer, freer, more reliable partners higher and explains the score', () => {
    const near = { ...base, id: 'near', lat: 19.121 };
    const farther = { ...base, id: 'farther', orgName: 'Far Co', lat: 19.17 };
    const r = rankPartners(req, [farther, near]);
    expect(r.recommended?.partnerId).toBe('near');
    const c = r.candidates[0];
    expect(c.score).toBeCloseTo(
      c.breakdown.distance + c.breakdown.capacity + c.breakdown.reliability + c.breakdown.availability,
      1,
    );
    expect(c.explanation).toMatch(/Accepts PET; .* km away within its 10 km area/);
  });

  it('is deterministic for the same input', () => {
    const ps = [base, { ...base, id: 'b' }, { ...base, id: 'c', lat: 19.13 }];
    expect(rankPartners(req, ps)).toEqual(rankPartners(req, [...ps].reverse()));
  });

  it('applies the recycler minimum lot strictly, and as pooling advice in preview mode', () => {
    const rec = { ...base, minLotKg: 200, capacityKg: 10000 };
    const strict = rankPartners({ ...req, kind: 'recycler' }, [rec]);
    expect(strict.excluded[0].reasons[0]).toContain('below its 200 kg minimum lot');
    const preview = rankPartners({ ...req, kind: 'recycler', mode: 'preview' }, [rec]);
    expect(preview.candidates[0].needsPooling).toBe(true);
    expect(preview.candidates[0].quantityFit).toBe('Needs pooling: 100 of 200 kg minimum lot');
    expect(preview.recommended).toBeNull();
  });

  it('awards availability points only on working days', () => {
    const monday = new Date('2026-11-16T10:00:00');
    const sunday = new Date('2026-11-15T10:00:00');
    expect(rankPartners({ ...req, date: monday }, [base]).candidates[0].breakdown.availability).toBe(10);
    expect(rankPartners({ ...req, date: sunday }, [base]).candidates[0].breakdown.availability).toBe(0);
  });

  it('smooths reliability so new partners start neutral', () => {
    expect(reliability(0, 0)).toBe(0.5);
    expect(reliability(8, 0)).toBeCloseTo(0.9);
    expect(reliability(0, 3)).toBeCloseTo(0.2);
  });
});
