import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

// Isolated environment: in-memory database, temporary storage, generous rate limits.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cpe-e2e-'));
Object.assign(process.env, {
  SQLITE_PATH: ':memory:',
  STORAGE_DIR: tmp,
  JWT_SECRET: 'e2e-test-secret-that-is-long-enough-to-pass-1234567890',
  GEMINI_API_KEY: '',
  RATE_LOGIN_PER_MIN: '1000',
  RATE_CLASSIFY_PER_MIN: '1000',
  SEED_ON_BOOT: 'true',
  DEMO_MODE: 'true',
  AI_DEMO_CACHE: 'false',
});

import { INestApplication } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AI_PROVIDER, AiProvider, AiUnavailableError } from '../src/classification/ai.provider';
import { AiClassification } from '../src/classification/ai.validation';
import { configureApp } from '../src/main';

/** Test double for the vision provider. Used only in tests, never in the app. */
class StubAi implements AiProvider {
  readonly name = 'stub';
  readonly model = 'stub-model';
  next: AiClassification | Error = this.answer('PET', 0.93);
  calls = 0;
  isConfigured() {
    return true;
  }
  answer(type: AiClassification['plastic_type'], confidence: number): AiClassification {
    return {
      plastic_type: type,
      confidence,
      visual_observations: ['Clear rigid bottles'],
      classification_reason: 'Test answer',
      mixed_materials: false,
      contamination_visible: false,
      review_required: false,
    };
  }
  async classify() {
    this.calls++;
    if (this.next instanceof Error) throw this.next;
    return this.next;
  }
}

const photo = (type: string) => {
  const dir = path.resolve(__dirname, '..', '..', 'samples', 'photos', type);
  return fs.readFileSync(
    path.join(
      dir,
      fs.readdirSync(dir).find((f) => /\.(jpe?g|png)$/i.test(f))!,
    ),
  );
};
const day = (offset: number, hour = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};

describe('CPE Platform end to end', () => {
  let app: INestApplication;
  const ai = new StubAi();
  const tokens: Record<string, string> = {};
  let http: ReturnType<typeof request>;
  const as = (who: string) => ({ Authorization: `Bearer ${tokens[who]}` });

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(AI_PROVIDER)
      .useValue(ai)
      .compile();
    app = mod.createNestApplication<NestExpressApplication>();
    configureApp(app as NestExpressApplication);
    await app.init();
    http = request(app.getHttpServer());
    for (const who of ['meadows', 'ecoloop', 'plantx', 'admin', 'harbourscrap']) {
      const res = await http
        .post('/api/auth/login')
        .send({ email: `${who}@cpe.test`, password: 'Demo@1234' })
        .expect(200);
      tokens[who] = res.body.access_token;
    }
  }, 60_000);

  afterAll(async () => {
    await app.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  describe('authentication and role enforcement', () => {
    it('rejects bad credentials with a generic message', async () => {
      const r = await http
        .post('/api/auth/login')
        .send({ email: 'meadows@cpe.test', password: 'wrong-pass1' })
        .expect(401);
      expect(r.body.message).toBe('Incorrect email or password');
    });

    it('requires a token for protected routes', () => http.get('/api/listings/mine').expect(401));

    it('enforces roles on the server, not only in the UI', async () => {
      await http.get('/api/listings/mine').set(as('plantx')).expect(403);
      await http.get('/api/admin/users').set(as('meadows')).expect(403);
      await http.get('/api/collector/queue').set(as('meadows')).expect(403);
      await http.post('/api/classifications').set(as('ecoloop')).expect(403);
    });

    it('registers a generator as active and a collector as pending verification', async () => {
      const g = await http
        .post('/api/auth/register')
        .send({
          email: 'newsociety@cpe.test',
          password: 'Secret123',
          role: 'GENERATOR',
          displayName: 'Test Person',
          orgName: 'Test Society',
          orgType: 'Housing society',
          areaId: 'powai',
          address: 'Somewhere, Powai',
        })
        .expect(201);
      expect(g.body.user.status).toBe('ACTIVE');
      const c = await http
        .post('/api/auth/register')
        .send({
          email: 'newcollector@cpe.test',
          password: 'Secret123',
          role: 'COLLECTOR',
          displayName: 'Collector Person',
          orgName: 'C Co',
          orgType: 'Collection agency',
          areaId: 'powai',
          address: 'Powai',
          profile: { acceptedTypes: ['PET'], serviceRadiusKm: 10, capacityKg: 300, workingDays: [1, 2, 3] },
        })
        .expect(201);
      expect(c.body.user.status).toBe('PENDING');
      await http
        .post('/api/auth/register')
        .send({
          email: 'x@cpe.test',
          password: 'Secret123',
          role: 'ADMIN',
          displayName: 'X',
          orgName: 'X',
          orgType: 'Platform',
          areaId: 'powai',
          address: 'X',
        })
        .expect(400);
      await http
        .post('/api/auth/register')
        .send({
          email: 'weak@cpe.test',
          password: 'short',
          role: 'GENERATOR',
          displayName: 'X',
          orgName: 'X',
          orgType: 'Office',
          areaId: 'powai',
          address: 'XYZ',
        })
        .expect(400);
    });

    it('logout invalidates the token', async () => {
      const r = await http.post('/api/auth/login').send({ email: 'chai@cpe.test', password: 'Demo@1234' }).expect(200);
      const t = { Authorization: `Bearer ${r.body.access_token}` };
      await http.get('/api/auth/me').set(t).expect(200);
      await http.post('/api/auth/logout').set(t).expect(200);
      await http.get('/api/auth/me').set(t).expect(401);
    });
  });

  describe('classification controls', () => {
    it('rejects files that are not images regardless of declared type', async () => {
      await http
        .post('/api/classifications')
        .set(as('meadows'))
        .attach('image', Buffer.from('%PDF-1.4 fake'), { filename: 'x.jpg', contentType: 'image/jpeg' })
        .expect(400);
    });

    it('marks low confidence for review and refuses to publish without it', async () => {
      ai.next = ai.answer('PP', 0.55);
      const c = await http
        .post('/api/classifications')
        .set(as('meadows'))
        .attach('image', photo('PP'), 'pp.jpg')
        .expect(201);
      expect(c.body.review_required).toBe(true);
      expect(c.body.confidence_band).toBe('LOW');
      await http
        .post('/api/listings')
        .set(as('meadows'))
        .send({
          classificationId: c.body.id,
          plasticType: 'PP',
          estimatedKg: 10,
          pickupFrom: day(1),
          pickupTo: day(3),
        })
        .expect(400);
      const ok = await http
        .post('/api/listings')
        .set(as('meadows'))
        .send({
          classificationId: c.body.id,
          plasticType: 'HDPE',
          reviewed: true,
          estimatedKg: 10,
          pickupFrom: day(1),
          pickupTo: day(3),
        })
        .expect(201);
      const d = await http.get(`/api/listings/${ok.body.id}`).set(as('meadows')).expect(200);
      expect(d.body.classification.confirmed_by).toBe('HUMAN_OVERRIDE');
    });

    it('reports AI unavailable honestly instead of inventing a result', async () => {
      ai.next = new AiUnavailableError('TIMEOUT', 'No answer within 20s');
      const c = await http
        .post('/api/classifications')
        .set(as('meadows'))
        .attach('image', photo('HDPE'), 'h.jpg')
        .expect(201);
      expect(c.body.status).toBe('UNAVAILABLE');
      expect(c.body.plastic_type).toBeNull();
      expect(c.body.review_required).toBe(true);
    });

    it('rejects model output that fails validation', async () => {
      ai.next = new AiUnavailableError('INVALID_OUTPUT', 'bad');
      const c = await http
        .post('/api/classifications')
        .set(as('meadows'))
        .attach('image', photo('PS'), 'ps.jpg')
        .expect(201);
      expect(c.body.status).toBe('INVALID');
    });
  });

  describe('full journey: photo to recycled kilogram', () => {
    let listingId = '';
    let batchId = '';
    let qrToken = '';
    let ecoloopId = '';
    let plantxId = '';
    let before: any;

    it('captures baseline impact', async () => {
      before = (await http.get('/api/impact').set(as('admin')).expect(200)).body;
      expect(before.totals.verifiedKg).toBeGreaterThan(0);
    });

    it('generator photographs PET and publishes 100 kg', async () => {
      ai.next = ai.answer('PET', 0.93);
      const c = await http
        .post('/api/classifications')
        .set(as('meadows'))
        .attach('image', photo('PET'), 'pet.jpg')
        .expect(201);
      expect(c.body).toMatchObject({
        status: 'OK',
        plastic_type: 'PET',
        confidence: 0.93,
        confidence_band: 'HIGH',
        review_required: false,
      });
      const l = await http
        .post('/api/listings')
        .set(as('meadows'))
        .send({
          classificationId: c.body.id,
          plasticType: 'PET',
          estimatedKg: 100,
          pickupFrom: day(1),
          pickupTo: day(4),
        })
        .expect(201);
      listingId = l.body.id;
      await http
        .post('/api/listings')
        .set(as('meadows'))
        .send({
          classificationId: c.body.id,
          plasticType: 'PET',
          estimatedKg: 100,
          pickupFrom: day(1),
          pickupTo: day(4),
        })
        .expect(409);
    });

    it('matching recommends a nearby PET collector and explains exclusions', async () => {
      const m = await http.get(`/api/listings/${listingId}/matches`).set(as('meadows')).expect(200);
      expect(m.body.collectors.recommended.orgName).toBe('EcoLoop Collections');
      ecoloopId = m.body.collectors.recommended.partnerId;
      const reasons = Object.fromEntries(m.body.collectors.excluded.map((e: any) => [e.orgName, e.reasons.join('; ')]));
      expect(reasons['Harbour Scrap Co.']).toContain('Does not accept PET');
      expect(reasons['GreenCart Collectors']).toContain('Marked as unavailable');
      expect(reasons['NewLeaf Pickups']).toContain('Awaiting platform verification');
      expect(m.body.recyclers.candidates.some((r: any) => r.orgName === 'Plant X Circular Polymers')).toBe(true);
    });

    it('refuses a pickup request to an ineligible collector', async () => {
      const harbour = (await http.get('/api/auth/me').set(as('harbourscrap'))).body.id;
      const r = await http
        .post(`/api/listings/${listingId}/request`)
        .set(as('meadows'))
        .send({ collectorId: harbour })
        .expect(409);
      expect(r.body.message).toContain('Does not accept PET');
    });

    it('generator requests; collector accepts, schedules and weighs', async () => {
      await http
        .post(`/api/listings/${listingId}/request`)
        .set(as('meadows'))
        .send({ collectorId: ecoloopId })
        .expect(200);
      await http.post(`/api/listings/${listingId}/accept`).set(as('meadows')).expect(403);
      await http.post(`/api/listings/${listingId}/collect`).set(as('ecoloop')).send({ actualKg: 96 }).expect(409);
      await http.post(`/api/listings/${listingId}/accept`).set(as('ecoloop')).expect(200);
      await http
        .post(`/api/listings/${listingId}/schedule`)
        .set(as('ecoloop'))
        .send({ scheduledFor: day(30, 11) })
        .expect(400);
      await http
        .post(`/api/listings/${listingId}/schedule`)
        .set(as('ecoloop'))
        .send({ scheduledFor: day(2, 11) })
        .expect(200);
      const r = await http
        .post(`/api/listings/${listingId}/collect`)
        .set(as('ecoloop'))
        .send({ actualKg: 96 })
        .expect(200);
      expect(r.body.status).toBe('COLLECTED');
      await http
        .post(`/api/listings/${listingId}/cancel`)
        .set(as('meadows'))
        .send({ reason: 'changed mind' })
        .expect(409);
    });

    it('collector pools it with another PET pickup into a QR-labelled batch', async () => {
      const q = await http.get('/api/collector/queue').set(as('ecoloop')).expect(200);
      const pet = q.body.filter((l: any) => l.status === 'COLLECTED' && l.plasticType === 'PET' && !l.batchId);
      expect(pet.length).toBeGreaterThanOrEqual(2);
      const b = await http
        .post('/api/batches')
        .set(as('ecoloop'))
        .send({ listingIds: pet.map((l: any) => l.id) })
        .expect(201);
      batchId = b.body.id;
      const detail = await http.get(`/api/batches/${batchId}`).set(as('ecoloop')).expect(200);
      qrToken = detail.body.qrToken;
      expect(detail.body.totalKg).toBeCloseTo(96 + 42.5, 1);
      const m = await http.get(`/api/batches/${batchId}/matches`).set(as('ecoloop')).expect(200);
      expect(m.body.recommended.orgName).toBe('Plant X Circular Polymers');
      plantxId = m.body.recommended.partnerId;
      await http.post(`/api/batches/${batchId}/dispatch`).set(as('ecoloop')).send({ recyclerId: plantxId }).expect(200);
    });

    it('anyone scanning the QR sees custody without private names', async () => {
      const t = await http.get(`/api/trace/${qrToken}`).expect(200);
      expect(t.body.access).toBe('public');
      expect(t.body.batch.status).toBe('DISPATCHED');
      expect(t.body.sources.every((s: any) => s.generator !== 'Green Meadows CHS')).toBe(true);
      expect(t.body.custody.map((e: any) => e.action)).toEqual(
        expect.arrayContaining(['listing.created', 'listing.collect', 'batch.created', 'batch.dispatch']),
      );
      await http.get('/api/trace/not-a-real-token-123').expect(404);
    });

    it('recycler verifies at intake and confirms recycling; rewards follow', async () => {
      const rewardsBefore = (await http.get('/api/rewards/me').set(as('meadows'))).body.balance;
      await http.post(`/api/batches/${batchId}/receive`).set(as('ecoloop')).send({}).expect(403);
      await http.post(`/api/batches/${batchId}/recycle`).set(as('plantx')).send({ outputKg: 10 }).expect(409);
      await http
        .post(`/api/batches/${batchId}/receive`)
        .set(as('plantx'))
        .send({
          verifiedType: 'PET',
          receivedKg: 138,
          qualityGrade: 'A',
          contaminationPct: 1.5,
          decision: 'ACCEPTED',
          acceptedKg: 999,
        })
        .expect(400);
      await http
        .post(`/api/batches/${batchId}/receive`)
        .set(as('plantx'))
        .send({
          verifiedType: 'PET',
          receivedKg: 138,
          qualityGrade: 'A',
          contaminationPct: 1.5,
          decision: 'ACCEPTED',
          acceptedKg: 136,
        })
        .expect(200);
      await http.post(`/api/batches/${batchId}/recycle`).set(as('plantx')).send({ outputKg: 200 }).expect(400);
      await http.post(`/api/batches/${batchId}/recycle`).set(as('plantx')).send({ outputKg: 124.5 }).expect(200);
      const l = await http.get(`/api/listings/${listingId}`).set(as('meadows')).expect(200);
      expect(l.body.status).toBe('RECYCLED');
      const stages = l.body.timeline.map((e: any) => e.toStatus).filter(Boolean);
      expect(stages).toEqual(
        expect.arrayContaining([
          'LISTED',
          'REQUESTED',
          'ACCEPTED',
          'SCHEDULED',
          'COLLECTED',
          'IN_TRANSIT',
          'RECEIVED',
          'RECYCLED',
        ]),
      );
      const rw = await http.get('/api/rewards/me').set(as('meadows')).expect(200);
      const share = (96 / 138.5) * 136;
      expect(rw.body.balance - rewardsBefore).toBe(Math.round((Math.round(share * 10) / 10) * 10));
    });

    it('impact dashboard reflects the newly verified kilograms and CO2', async () => {
      const after = (await http.get('/api/impact').set(as('admin')).expect(200)).body;
      expect(after.totals.verifiedKg - before.totals.verifiedKg).toBeCloseTo(136, 0);
      const pet = after.co2.byType.find((x: any) => x.plasticType === 'PET');
      expect(pet.factor).toBeGreaterThan(1);
      expect(after.co2.totalKg - before.co2.totalKg).toBeCloseTo(136 * pet.factor, 0);
    });

    it('scopes impact to the caller', async () => {
      const g = (await http.get('/api/impact').set(as('meadows')).expect(200)).body;
      const a = (await http.get('/api/impact').set(as('admin')).expect(200)).body;
      expect(g.scope).toBe('GENERATOR');
      expect(g.totals.verifiedKg).toBeLessThan(a.totals.verifiedKg);
    });
  });

  describe('admin', () => {
    it('lists exceptions including weight, mismatch, rejection and unmatched listings', async () => {
      const r = await http.get('/api/admin/exceptions').set(as('admin')).expect(200);
      const all = [...r.body.listings, ...r.body.batches].flatMap((x: any) => x.exceptions).join(' | ');
      expect(all).toMatch(/Weight differs from estimate/);
      expect(all).toMatch(/Verified as PP, declared HDPE/);
      expect(all).toMatch(/Rejected at intake/);
      expect(all).toMatch(/not yet dispatched/);
      expect(r.body.unmatched.some((u: any) => u.plasticType === 'OTHER')).toBe(true);
    });

    it('audits emission factor changes and can reset the demo', async () => {
      await http
        .put('/api/admin/emission-factors/PP')
        .set(as('admin'))
        .send({ kgCo2ePerKg: 1.0, basis: 'test', source: 'test source' })
        .expect(200);
      const ev = await http.get('/api/admin/events?action=factor.updated').set(as('admin')).expect(200);
      expect(ev.body[0].note).toContain('PP');
      const reset = await http.post('/api/admin/demo/reset').set(as('admin')).expect(200);
      expect(reset.body.ok).toBe(true);
    });
  });
});
