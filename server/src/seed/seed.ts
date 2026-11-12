import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import { DataSource, EntityManager } from 'typeorm';
import { AiType, ConfirmedBy, PlasticType, QualityGrade, Role, UserStatus } from '../common/domain';
import { fmtSlot, round } from '../common/geo';
import {
  AuditEvent,
  Batch,
  Classification,
  EmissionFactor,
  Listing,
  Notification,
  RewardEntry,
} from '../exchange/entities';
import { PartnerSnapshot, rankPartners } from '../exchange/matching';
import { Area, PartnerProfile, User } from '../users/user.entity';

/**
 * FICTIONAL demonstration data for Plant X. Organisation names, people and
 * quantities are invented. Area names are real places used only to give the
 * map a believable shape. Every record is flagged isSample = true.
 */

export const DEMO_PASSWORD = 'Demo@1234';

const AREAS: Array<[string, string, number, number]> = [
  ['powai', 'Powai', 19.1176, 72.906],
  ['andheri-east', 'Andheri East', 19.1136, 72.8697],
  ['bandra-west', 'Bandra West', 19.0596, 72.8295],
  ['dadar', 'Dadar', 19.0178, 72.8478],
  ['kurla', 'Kurla', 19.0726, 72.8845],
  ['ghatkopar', 'Ghatkopar', 19.086, 72.9081],
  ['chembur', 'Chembur', 19.0522, 72.9005],
  ['thane-west', 'Thane West', 19.2183, 72.9781],
  ['vashi', 'Vashi', 19.0771, 72.9986],
  ['borivali-west', 'Borivali West', 19.2307, 72.8567],
  ['taloja', 'Taloja MIDC', 19.0657, 73.117],
  ['bhiwandi', 'Bhiwandi', 19.2813, 73.0483],
];

interface SeedUser {
  key: string;
  email: string;
  role: Role;
  org: string;
  orgType: string;
  person: string;
  area: string;
  dLat?: number;
  dLng?: number;
  status?: UserStatus;
  profile?: {
    types: PlasticType[];
    radius: number;
    capacity: number;
    minLot?: number;
    days: number[];
    available?: boolean;
  };
  /** Typical kg per listing for generators. */
  kg?: [number, number];
}

const WEEKDAYS = [1, 2, 3, 4, 5, 6];
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

const USERS: SeedUser[] = [
  {
    key: 'admin',
    email: 'admin@cpe.test',
    role: 'ADMIN',
    org: 'Plant X Circularity Office',
    orgType: 'Platform',
    person: 'Meera Kulkarni',
    area: 'taloja',
  },
  // Generators
  {
    key: 'meadows',
    email: 'meadows@cpe.test',
    role: 'GENERATOR',
    org: 'Green Meadows CHS',
    orgType: 'Housing society',
    person: 'Rohan Desai',
    area: 'powai',
    dLat: 0.002,
    dLng: -0.003,
    kg: [40, 110],
  },
  {
    key: 'sunrise',
    email: 'sunrise@cpe.test',
    role: 'GENERATOR',
    org: 'Sunrise Towers CHS',
    orgType: 'Housing society',
    person: 'Anita Shah',
    area: 'andheri-east',
    kg: [30, 90],
  },
  {
    key: 'vidyanagar',
    email: 'campus@cpe.test',
    role: 'GENERATOR',
    org: 'Vidyanagar Institute of Technology',
    orgType: 'College / school',
    person: 'Prof. S. Iyer',
    area: 'kurla',
    kg: [50, 160],
  },
  {
    key: 'harbourview',
    email: 'harbourview@cpe.test',
    role: 'GENERATOR',
    org: 'Harbour View Offices',
    orgType: 'Office',
    person: 'Kabir Mehta',
    area: 'bandra-west',
    kg: [20, 70],
  },
  {
    key: 'chai',
    email: 'chai@cpe.test',
    role: 'GENERATOR',
    org: 'Chai Junction Cafe',
    orgType: 'Small business',
    person: 'Farah Khan',
    area: 'dadar',
    kg: [8, 35],
  },
  {
    key: 'lakeside',
    email: 'lakeside@cpe.test',
    role: 'GENERATOR',
    org: 'Lakeside Residency CHS',
    orgType: 'Housing society',
    person: 'Vikram Rao',
    area: 'thane-west',
    kg: [30, 100],
  },
  {
    key: 'techpark',
    email: 'techpark@cpe.test',
    role: 'GENERATOR',
    org: 'TechPark One',
    orgType: 'Office',
    person: 'Neha Joshi',
    area: 'vashi',
    kg: [25, 90],
  },
  {
    key: 'bluelotus',
    email: 'bluelotus@cpe.test',
    role: 'GENERATOR',
    org: 'Blue Lotus Restaurant',
    orgType: 'Small business',
    person: 'Arjun Pillai',
    area: 'chembur',
    kg: [10, 45],
  },
  {
    key: 'orchid',
    email: 'orchid@cpe.test',
    role: 'GENERATOR',
    org: 'Orchid Residency',
    orgType: 'Housing society',
    person: 'Sunita Nair',
    area: 'borivali-west',
    kg: [25, 85],
  },
  {
    key: 'northgate',
    email: 'northgate@cpe.test',
    role: 'GENERATOR',
    org: 'Northgate School',
    orgType: 'College / school',
    person: 'Mr. D. Fernandes',
    area: 'ghatkopar',
    kg: [20, 80],
  },
  // Collectors
  {
    key: 'ecoloop',
    email: 'ecoloop@cpe.test',
    role: 'COLLECTOR',
    org: 'EcoLoop Collections',
    orgType: 'Collection agency',
    person: 'Sameer Patil',
    area: 'powai',
    dLat: 0.003,
    dLng: -0.001,
    profile: { types: ['PET', 'HDPE', 'PP', 'LDPE'], radius: 14, capacity: 800, days: WEEKDAYS },
  },
  {
    key: 'swachh',
    email: 'swachh@cpe.test',
    role: 'COLLECTOR',
    org: 'Swachh Haul Partners',
    orgType: 'Collection partner',
    person: 'Imran Shaikh',
    area: 'andheri-east',
    profile: { types: ['PET', 'HDPE', 'PP', 'PVC', 'PS'], radius: 16, capacity: 500, days: WEEKDAYS },
  },
  {
    key: 'greencart',
    email: 'greencart@cpe.test',
    role: 'COLLECTOR',
    org: 'GreenCart Collectors',
    orgType: 'Independent collector',
    person: 'Prakash Gawde',
    area: 'thane-west',
    profile: { types: ['PET', 'HDPE', 'LDPE'], radius: 12, capacity: 400, days: WEEKDAYS, available: false },
  },
  {
    key: 'harbourscrap',
    email: 'harbourscrap@cpe.test',
    role: 'COLLECTOR',
    org: 'Harbour Scrap Co.',
    orgType: 'Collection agency',
    person: "Joseph D'Souza",
    area: 'dadar',
    profile: { types: ['HDPE', 'PP', 'LDPE'], radius: 12, capacity: 300, days: WEEKDAYS },
  },
  {
    key: 'newleaf',
    email: 'newleaf@cpe.test',
    role: 'COLLECTOR',
    org: 'NewLeaf Pickups',
    orgType: 'Independent collector',
    person: 'Ritu Sharma',
    area: 'chembur',
    status: 'PENDING',
    profile: { types: ['PET', 'PP'], radius: 10, capacity: 200, days: WEEKDAYS },
  },
  {
    key: 'vashikn',
    email: 'vashi@cpe.test',
    role: 'COLLECTOR',
    org: 'Vashi Kabadi Network',
    orgType: 'Collection partner',
    person: 'Ganesh More',
    area: 'vashi',
    profile: { types: ['PET', 'HDPE', 'PP', 'LDPE', 'PS'], radius: 12, capacity: 400, days: ALL_DAYS },
  },
  // Recyclers
  {
    key: 'plantx',
    email: 'plantx@cpe.test',
    role: 'RECYCLER',
    org: 'Plant X Circular Polymers',
    orgType: 'Processing facility',
    person: 'Dr. Leena Menon',
    area: 'taloja',
    profile: { types: ['PET', 'HDPE', 'PP'], radius: 60, capacity: 20000, minLot: 50, days: WEEKDAYS },
  },
  {
    key: 'thanepoly',
    email: 'thanepoly@cpe.test',
    role: 'RECYCLER',
    org: 'Thane PolyRecyclers',
    orgType: 'Recycling company',
    person: 'Ashok Bhosale',
    area: 'thane-west',
    dLat: -0.018,
    dLng: -0.008,
    profile: { types: ['LDPE', 'PP', 'PS'], radius: 45, capacity: 8000, minLot: 100, days: WEEKDAYS },
  },
  {
    key: 'westernpvc',
    email: 'westernpvc@cpe.test',
    role: 'RECYCLER',
    org: 'Western PVC Reprocessors',
    orgType: 'Recycling company',
    person: 'Harish Jain',
    area: 'bhiwandi',
    profile: { types: ['PVC'], radius: 50, capacity: 5000, minLot: 150, days: WEEKDAYS },
  },
];

/** EPA WARM v15 (May 2019), Exhibit 5-3, converted from MTCO2E per short ton. */
const WARM_URL =
  'https://19january2021snapshot.epa.gov/sites/static/files/2019-06/documents/warm_v15_containers_packaging_non-durable_goods.pdf';
const SHORT_TON_T = 0.907185;
const FACTORS: Array<[PlasticType, number | null, string]> = [
  [
    'PET',
    round((0.02 + 1.15) / SHORT_TON_T, 2),
    'Avoided = landfilling (+0.02) minus recycling (-1.15) MTCO2E per short ton = 1.17; divided by 0.907185 t per short ton.',
  ],
  [
    'HDPE',
    round((0.02 + 0.85) / SHORT_TON_T, 2),
    'Avoided = landfilling (+0.02) minus recycling (-0.85) MTCO2E per short ton = 0.87; divided by 0.907185 t per short ton.',
  ],
  ['PVC', null, 'WARM v15 gives no recycling factor for PVC (NA). Excluded until a sourced factor is entered.'],
  ['LDPE', null, 'WARM v15 gives no recycling factor for LDPE (NA). Excluded until a sourced factor is entered.'],
  ['PP', null, 'WARM v15 gives no recycling factor for PP (NA). Excluded until a sourced factor is entered.'],
  ['PS', null, 'WARM v15 gives no recycling factor for PS (NA). Excluded until a sourced factor is entered.'],
  ['OTHER', null, 'Multi-layer and unidentified plastics have no recycling factor. Excluded.'],
];

const OBS: Record<PlasticType, string[]> = {
  PET: [
    'Clear, rigid bottles',
    'Thin walls with a moulded base',
    'Screw-neck finish typical of drinking-water bottles',
  ],
  HDPE: ['Opaque, thick-walled containers', 'Matte surface with a moulded handle', 'Coloured detergent-style cans'],
  PVC: ['Rigid grey pipe offcuts', 'Glossy, dense material', 'Solvent-weld ends visible'],
  LDPE: ['Soft, flexible film', 'Crumpled carry bags and pouches', 'Stretches without tearing'],
  PP: ['Rigid food tubs and lids', 'Slightly waxy surface', 'Living-hinge caps'],
  PS: ['White expanded foam pieces', 'Brittle disposable cups', 'Beaded texture when broken'],
  OTHER: ['Metallised snack wrappers', 'Layered laminate visible at torn edges', 'Mixed printed packaging'],
};

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const H = 3600_000;
const D = 24 * H;

export async function seedDatabase(ds: DataSource, opts: { now?: Date; minimal?: boolean } = {}) {
  const now = opts.now ?? new Date();
  const rand = rng(20261112);
  const pick = <T>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
  const between = (a: number, b: number) => a + rand() * (b - a);
  const code = (p: string) => `${p}-${randomBytes(3).toString('hex').toUpperCase()}`;

  return ds.transaction(async (m: EntityManager) => {
    // ------------------------------------------------------------ wipe
    for (const e of [
      Notification,
      RewardEntry,
      AuditEvent,
      Listing,
      Batch,
      Classification,
      PartnerProfile,
      User,
      Area,
      EmissionFactor,
    ]) {
      await m.createQueryBuilder().delete().from(e).execute();
    }

    // ----------------------------------------------------------- areas
    const areas = new Map<string, Area>();
    for (const [id, name, lat, lng] of AREAS) {
      areas.set(
        id,
        await m.save(
          m.create(Area, {
            id,
            name,
            city: id === 'taloja' || id === 'bhiwandi' || id === 'vashi' || id === 'thane-west' ? 'MMR' : 'Mumbai',
            lat,
            lng,
          }),
        ),
      );
    }

    // ------------------------------------------------------- factors
    for (const [type, f, basis] of FACTORS) {
      await m.save(
        m.create(EmissionFactor, {
          plasticType: type,
          kgCo2ePerKg: f,
          basis,
          source: 'US EPA WARM Version 15 (May 2019), Exhibit 5-3: Net Emissions for Plastics',
          sourceUrl: WARM_URL,
          updatedAt: now,
          updatedBy: 'Seed data',
        }),
      );
    }

    // ----------------------------------------------------------- users
    const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
    const u = new Map<string, User>();
    const createdAt = new Date(now.getTime() - 140 * D);
    for (const s of USERS) {
      const a = areas.get(s.area)!;
      const user = await m.save(
        m.create(User, {
          email: s.email,
          passwordHash: hash,
          displayName: s.person,
          orgName: s.org,
          orgType: s.orgType,
          role: s.role,
          status: s.status ?? 'ACTIVE',
          areaId: a.id,
          address: `${s.org}, ${a.name}`,
          lat: round(a.lat + (s.dLat ?? 0), 5),
          lng: round(a.lng + (s.dLng ?? 0), 5),
          phone: null,
          tokenVersion: 0,
          isSample: true,
          createdAt,
        }),
      );
      if (s.profile) {
        await m.save(
          m.create(PartnerProfile, {
            userId: user.id,
            acceptedTypes: s.profile.types,
            serviceRadiusKm: s.profile.radius,
            capacityKg: s.profile.capacity,
            minLotKg: s.profile.minLot ?? 0,
            workingDays: s.profile.days,
            isAvailable: s.profile.available ?? true,
          }),
        );
      }
      u.set(s.key, user);
    }
    const areaName = (id: string) => areas.get(id)?.name ?? id;
    const snap = (keys: string[]): PartnerSnapshot[] =>
      keys.map((k) => {
        const s = USERS.find((x) => x.key === k)!;
        const usr = u.get(k)!;
        return {
          id: usr.id,
          orgName: usr.orgName,
          areaName: areaName(usr.areaId),
          status: usr.status,
          lat: usr.lat,
          lng: usr.lng,
          acceptedTypes: s.profile!.types,
          serviceRadiusKm: s.profile!.radius,
          capacityKg: s.profile!.capacity,
          minLotKg: s.profile!.minLot ?? 0,
          workingDays: s.profile!.days,
          isAvailable: s.profile!.available ?? true,
          openLoadKg: 0,
          completed: 0,
          declined: 0,
        };
      });
    const collectorSnaps = snap(USERS.filter((x) => x.role === 'COLLECTOR').map((x) => x.key));
    const recyclerSnaps = snap(USERS.filter((x) => x.role === 'RECYCLER').map((x) => x.key));
    const byId = new Map([...u.values()].map((x) => [x.id, x]));

    // ---------------------------------------------------------- events
    const events: Partial<AuditEvent>[] = [];
    const ev = (
      at: Date,
      actor: User | null,
      action: string,
      e: {
        listingId?: string | null;
        batchId?: string | null;
        entityType?: AuditEvent['entityType'];
        entityId?: string;
        from?: string | null;
        to?: string | null;
        note?: string;
        data?: Record<string, unknown>;
      },
    ) =>
      events.push({
        at,
        entityType: e.entityType ?? (e.listingId ? 'listing' : 'batch'),
        entityId: e.entityId ?? e.listingId ?? e.batchId ?? '',
        listingId: e.listingId ?? null,
        batchId: e.batchId ?? null,
        actorId: actor?.id ?? null,
        actorRole: actor?.role ?? 'SYSTEM',
        actorName: actor?.orgName ?? 'CPE Platform',
        action,
        fromStatus: e.from ?? null,
        toStatus: e.to ?? null,
        note: e.note ?? null,
        data: e.data ?? null,
      });

    // ------------------------------------------------ listing builder
    interface Draft {
      l: Listing;
      c: Classification;
      gen: User;
      timeline: { requested?: Date; accepted?: Date; scheduled?: Date; collected?: Date; cancelled?: Date };
      declinedBy?: User;
      skipBatch?: boolean;
    }
    const drafts: Draft[] = [];
    const typeWeights: Array<[PlasticType, number]> = [
      ['PET', 0.34],
      ['HDPE', 0.2],
      ['PP', 0.16],
      ['LDPE', 0.15],
      ['PVC', 0.06],
      ['PS', 0.05],
      ['OTHER', 0.04],
    ];
    const pickType = (): PlasticType => {
      let r = rand();
      for (const [t, w] of typeWeights) if ((r -= w) <= 0) return t;
      return 'PET';
    };

    const makeClassification = (
      gen: User,
      type: PlasticType,
      at: Date,
      style?: 'review' | 'override' | 'wrong',
    ): Classification => {
      let aiType: AiType = type;
      let conf = round(between(0.81, 0.97), 2);
      let confirmedBy: ConfirmedBy = 'AI_ACCEPTED';
      let reasons: string[] = [];
      const mode = style ?? (rand() < 0.07 ? 'review' : rand() < 0.04 ? 'override' : undefined);
      if (mode === 'review') {
        conf = round(between(0.55, 0.78), 2);
        confirmedBy = 'HUMAN_CONFIRMED';
        reasons = [`Model confidence ${Math.round(conf * 100)}% is below the 80% review threshold`];
      } else if (mode === 'override') {
        aiType = type === 'PP' ? 'HDPE' : type === 'LDPE' ? 'OTHER' : 'PP';
        conf = round(between(0.5, 0.72), 2);
        confirmedBy = 'HUMAN_OVERRIDE';
        reasons = [`Model confidence ${Math.round(conf * 100)}% is below the 80% review threshold`];
      } else if (mode === 'wrong') {
        // The model was wrong, the human accepted it after review.
        conf = round(between(0.62, 0.7), 2);
        confirmedBy = 'HUMAN_CONFIRMED';
        reasons = [`Model confidence ${Math.round(conf * 100)}% is below the 80% review threshold`];
      }
      if (type === 'OTHER') reasons.push('Classified as OTHER (multi-layer or unidentified resin)');
      return m.create(Classification, {
        userId: gen.id,
        imageFile: null,
        imageSha256: null,
        provider: 'sample',
        model: null,
        status: 'OK',
        errorCode: null,
        aiType,
        aiConfidence: conf,
        observations: OBS[aiType as PlasticType] ?? OBS.OTHER,
        reason: `Sample record: visual features consistent with ${aiType}.`,
        mixedMaterials: false,
        contaminationVisible: false,
        reviewRequired: reasons.length > 0,
        reviewReasons: reasons,
        confirmedType: type,
        confirmedBy,
        cached: false,
        latencyMs: null,
        isSample: true,
        createdAt: at,
      });
    };

    const newListing = (
      gen: User,
      type: PlasticType,
      kg: number,
      created: Date,
      style?: 'review' | 'override' | 'wrong',
    ): Draft => {
      const c = makeClassification(gen, type, created, style);
      const l = m.create(Listing, {
        code: code('LST'),
        generatorId: gen.id,
        classificationId: null,
        plasticType: type,
        estimatedKg: kg,
        actualKg: null,
        weightVariancePct: null,
        areaId: gen.areaId,
        lat: gen.lat,
        lng: gen.lng,
        address: gen.address,
        pickupFrom: new Date(created.getTime() + D),
        pickupTo: new Date(created.getTime() + 6 * D),
        notes: null,
        status: 'LISTED',
        collectorId: null,
        declinedCollectorIds: [],
        requestedAt: null,
        acceptedAt: null,
        scheduledFor: null,
        collectedAt: null,
        closedAt: null,
        cancelReason: null,
        batchId: null,
        isSample: true,
        createdAt: created,
        updatedAt: created,
      });
      const d: Draft = { l, c, gen, timeline: {} };
      drafts.push(d);
      return d;
    };

    const bestCollector = (l: Listing, exclude: string[] = []) =>
      rankPartners(
        {
          kind: 'collector',
          plasticType: l.plasticType,
          quantityKg: l.estimatedKg,
          lat: l.lat,
          lng: l.lng,
          date: l.pickupFrom,
          excludeIds: exclude,
        },
        collectorSnaps,
      );

    // ------------------------------------------------- history (Jul-Oct)
    const generators = USERS.filter((x) => x.role === 'GENERATOR');
    const start = new Date(now.getTime() - 134 * D).getTime();
    const end = new Date(now.getTime() - 24 * D).getTime();
    const N = opts.minimal ? 20 : 96;
    for (let i = 0; i < N; i++) {
      const s = pick(generators);
      const gen = u.get(s.key)!;
      const created = new Date(start + (end - start) * Math.sqrt(rand()));
      created.setHours(9 + Math.floor(rand() * 8), Math.floor(rand() * 60), 0, 0);
      const type = pickType();
      const kg = round(between(s.kg![0], s.kg![1]), 0);
      const d = newListing(gen, type, kg, created);
      const ranked = bestCollector(d.l);
      if (!ranked.recommended || rand() < 0.04) {
        d.timeline.cancelled = new Date(created.getTime() + between(2, 6) * D);
        d.l.cancelReason = ranked.recommended
          ? 'Material handed to municipal dry-waste drive'
          : 'No collector accepts this material in our area';
        continue;
      }
      let collector = byId.get(ranked.recommended.partnerId)!;
      d.timeline.requested = new Date(created.getTime() + between(1, 5) * H);
      if (ranked.candidates.length > 1 && rand() < 0.08) {
        // First choice declined; second accepted.
        d.declinedBy = collector;
        collector = byId.get(ranked.candidates[1].partnerId)!;
      }
      d.l.collectorId = collector.id;
      d.timeline.accepted = new Date(d.timeline.requested.getTime() + between(1, 8) * H);
      const sched = new Date(d.timeline.accepted.getTime() + between(18, 50) * H);
      sched.setHours(9 + Math.floor(rand() * 7), [0, 30][Math.floor(rand() * 2)], 0, 0);
      d.timeline.scheduled = sched;
      d.timeline.collected = new Date(sched.getTime() + between(0, 1.5) * H);
      d.l.actualKg = round(kg * between(0.92, 1.04), 1);
    }

    // Deliberate exception: weight discrepancies at pickup.
    const collectedDrafts = drafts
      .filter((d) => d.timeline.collected)
      .sort((a, b) => +a.timeline.collected! - +b.timeline.collected!);
    for (const [idx, factor] of [
      [8, 0.62],
      [31, 1.34],
      [55, 0.7],
    ] as const) {
      const d = collectedDrafts[Math.min(idx, collectedDrafts.length - 1)];
      if (d) d.l.actualKg = round(d.l.estimatedKg * factor, 1);
    }

    // ------------------------------------------------ batches (greedy pooling)
    interface BatchDraft {
      b: Batch;
      members: Draft[];
    }
    const batchDrafts: BatchDraft[] = [];
    const groups = new Map<string, Draft[]>();
    for (const d of collectedDrafts) {
      const k = `${d.l.collectorId}|${d.l.plasticType}`;
      groups.set(k, [...(groups.get(k) ?? []), d]);
    }
    const typeSeq = new Map<string, number>();
    const yieldRange: Record<PlasticType, [number, number]> = {
      PET: [0.88, 0.94],
      HDPE: [0.9, 0.95],
      PP: [0.88, 0.93],
      LDPE: [0.8, 0.88],
      PS: [0.84, 0.9],
      PVC: [0.86, 0.92],
      OTHER: [0.6, 0.7],
    };
    for (const [k, members] of groups) {
      const [collectorId, type] = k.split('|') as [string, PlasticType];
      const collector = byId.get(collectorId)!;
      const target = ['PET', 'HDPE', 'PP'].includes(type) ? 110 : 170;
      const makeBatch = (cur: Draft[]) => {
        if (cur.length === 0) return;
        const total = round(
          cur.reduce((s, d) => s + d.l.actualKg!, 0),
          1,
        );
        const ranked = rankPartners(
          { kind: 'recycler', plasticType: type, quantityKg: total, lat: collector.lat, lng: collector.lng },
          recyclerSnaps,
        );
        if (!ranked.recommended) return; // stays pooled with the collector
        const last = Math.max(...cur.map((d) => +d.timeline.collected!));
        const n = (typeSeq.get(type) ?? 0) + 1;
        typeSeq.set(type, n);
        const dispatched = new Date(last + between(14, 30) * H);
        const received = new Date(dispatched.getTime() + between(4, 10) * H);
        const recycled = new Date(received.getTime() + between(2, 5) * D);
        const contamination = round(between(0.5, 6), 1);
        const receivedKg = round(total * between(0.97, 1.0), 1);
        const partial = rand() < 0.12;
        const acceptedKg = partial ? round(receivedKg * between(0.8, 0.9), 1) : receivedKg;
        const g = rand();
        const grade: QualityGrade = g < 0.58 ? 'A' : g < 0.94 ? 'B' : 'C';
        const b = m.create(Batch, {
          code: `PX-${type}-${String(n).padStart(4, '0')}-S`,
          qrToken: randomBytes(18).toString('base64url'),
          collectorId,
          plasticType: type,
          totalKg: total,
          recyclerId: ranked.recommended.partnerId,
          status: 'RECYCLED',
          dispatchedAt: dispatched,
          verifiedType: type,
          receivedKg,
          acceptedKg,
          qualityGrade: grade,
          contaminationPct: contamination,
          decision: partial ? 'PARTIAL' : 'ACCEPTED',
          intakeNotes: partial ? 'Labels and caps removed; non-target items set aside' : null,
          receivedAt: received,
          outputKg: round(acceptedKg * between(...yieldRange[type]), 1),
          recycledAt: recycled,
          isSample: true,
          createdAt: new Date(last + between(1, 6) * H),
          updatedAt: recycled,
        });
        batchDrafts.push({ b, members: cur });
      };
      // Pool pickups until a batch reaches the target weight.
      const chunks: Draft[][] = [];
      let cur: Draft[] = [];
      for (const d of members) {
        cur.push(d);
        if (cur.reduce((s, x) => s + x.l.actualKg!, 0) >= target) {
          chunks.push(cur);
          cur = [];
        }
      }
      // Old leftovers join the last batch; recent ones stay with the collector (pending).
      if (cur.length && now.getTime() - Math.max(...cur.map((d) => +d.timeline.collected!)) > 14 * D) {
        if (chunks.length) chunks[chunks.length - 1].push(...cur);
        else chunks.push(cur);
      }
      chunks.forEach(makeBatch);
    }

    // Deliberate exception: type mismatch (declared HDPE, verified PP).
    const mismatch = batchDrafts.find(
      (x) =>
        x.b.plasticType === 'HDPE' &&
        x.b.recyclerId === u.get('plantx')!.id &&
        +x.b.receivedAt! > now.getTime() - 60 * D,
    );
    if (mismatch) {
      mismatch.b.verifiedType = 'PP';
      mismatch.b.qualityGrade = 'B';
      mismatch.b.intakeNotes = 'Material is PP rigid tubs, not HDPE. Accepted into the PP line.';
      for (const d of mismatch.members) {
        Object.assign(d.c, makeClassification(d.gen, 'HDPE', d.l.createdAt, 'wrong'));
      }
    }
    // Deliberate exception: contaminated LDPE batch rejected at intake.
    const rejected = batchDrafts.find((x) => x.b.plasticType === 'LDPE');
    if (rejected) {
      Object.assign(rejected.b, {
        status: 'REJECTED',
        decision: 'REJECTED',
        contaminationPct: 38,
        acceptedKg: 0,
        outputKg: null,
        recycledAt: null,
        qualityGrade: 'C',
        intakeNotes: 'Food residue and wet film throughout the bales. Rejected; returned to collector for disposal.',
      });
    }

    // ------------------------------------------------ recent, hand-made states
    const day = (offset: number, hour = 10) => {
      const d = new Date(now.getTime() + offset * D);
      d.setHours(hour, 0, 0, 0);
      return d;
    };
    const recent = (key: string, type: PlasticType, kg: number, createdOffset: number, style?: 'review' | 'override') =>
      newListing(u.get(key)!, type, kg, day(createdOffset, 9), style);
    const ecoloop = u.get('ecoloop')!;
    const swachh = u.get('swachh')!;
    const harbour = u.get('harbourscrap')!;
    const plantx = u.get('plantx')!;

    // Collected yesterday by EcoLoop, waiting to be pooled with the live-demo listing.
    const r1 = recent('sunrise', 'PET', 45, -3);
    Object.assign(r1.timeline, {
      requested: day(-3, 11),
      accepted: day(-3, 15),
      scheduled: day(-1, 10),
      collected: day(-1, 11),
    });
    r1.l.collectorId = ecoloop.id;
    r1.l.actualKg = 42.5;
    r1.skipBatch = true;
    // Request waiting for EcoLoop to accept.
    const r2 = recent('vidyanagar', 'HDPE', 75, -1);
    Object.assign(r2.timeline, { requested: day(-1, 12) });
    r2.l.collectorId = ecoloop.id;
    r2.l.pickupFrom = day(1, 0);
    r2.l.pickupTo = day(5, 0);
    // Scheduled for tomorrow.
    const r3 = recent('northgate', 'PP', 38, -2, 'review');
    Object.assign(r3.timeline, { requested: day(-2, 11), accepted: day(-2, 16), scheduled: day(1, 11) });
    r3.l.collectorId = ecoloop.id;
    r3.l.pickupTo = day(4, 0);
    // Open listing with a match.
    const r4 = recent('orchid', 'PS', 26, 0);
    r4.l.pickupFrom = day(1, 0);
    r4.l.pickupTo = day(6, 0);
    // Open listing nobody can take (multi-layer packaging).
    const r5 = recent('lakeside', 'OTHER', 30, -2);
    r5.l.pickupFrom = day(-1, 0);
    r5.l.pickupTo = day(8, 0);
    // Collected 12 days ago and never dispatched: stalled exception.
    const r6 = recent('chai', 'PP', 22, -15);
    Object.assign(r6.timeline, {
      requested: day(-15, 11),
      accepted: day(-14, 10),
      scheduled: day(-12, 10),
      collected: day(-12, 11),
    });
    r6.l.collectorId = harbour.id;
    r6.l.actualKg = 21.4;
    r6.skipBatch = true;
    // Dispatched to Plant X yesterday: waits in the recycler's intake queue.
    const r7a = recent('harbourview', 'PET', 70, -5);
    const r7b = recent('sunrise', 'PET', 82, -5);
    for (const [d, actual] of [
      [r7a, 66.8],
      [r7b, 84.1],
    ] as const) {
      Object.assign(d.timeline, {
        requested: day(-5, 12),
        accepted: day(-5, 16),
        scheduled: day(-3, 10),
        collected: day(-3, 11),
      });
      d.l.collectorId = swachh.id;
      d.l.actualKg = actual;
      d.skipBatch = true;
    }
    // Received at Plant X, recycling not yet confirmed.
    const r8 = recent('vidyanagar', 'HDPE', 120, -7);
    Object.assign(r8.timeline, {
      requested: day(-7, 12),
      accepted: day(-7, 14),
      scheduled: day(-5, 10),
      collected: day(-5, 11),
    });
    r8.l.collectorId = ecoloop.id;
    r8.l.actualKg = 118.2;
    r8.skipBatch = true;
    // A recent pickup that was declined, then taken by another collector.
    const r9 = recent('meadows', 'PET', 64, -9);
    Object.assign(r9.timeline, {
      requested: day(-9, 10),
      accepted: day(-9, 13),
      scheduled: day(-8, 10),
      collected: day(-8, 10),
    });
    r9.declinedBy = swachh;
    r9.l.collectorId = ecoloop.id;
    r9.l.actualKg = 63.1;
    r9.skipBatch = true;

    const n7 = (typeSeq.get('PET') ?? 0) + 1;
    typeSeq.set('PET', n7);
    batchDrafts.push({
      b: m.create(Batch, {
        code: `PX-PET-${String(n7).padStart(4, '0')}-S`,
        qrToken: randomBytes(18).toString('base64url'),
        collectorId: swachh.id,
        plasticType: 'PET',
        totalKg: round(66.8 + 84.1, 1),
        recyclerId: plantx.id,
        status: 'DISPATCHED',
        dispatchedAt: day(-1, 15),
        isSample: true,
        createdAt: day(-2, 17),
        updatedAt: day(-1, 15),
      }),
      members: [r7a, r7b],
    });
    const n8 = (typeSeq.get('HDPE') ?? 0) + 1;
    typeSeq.set('HDPE', n8);
    batchDrafts.push({
      b: m.create(Batch, {
        code: `PX-HDPE-${String(n8).padStart(4, '0')}-S`,
        qrToken: randomBytes(18).toString('base64url'),
        collectorId: ecoloop.id,
        plasticType: 'HDPE',
        totalKg: 118.2,
        recyclerId: plantx.id,
        status: 'RECEIVED',
        dispatchedAt: day(-4, 10),
        verifiedType: 'HDPE',
        receivedKg: 117.6,
        acceptedKg: 115.0,
        qualityGrade: 'A',
        contaminationPct: 2.2,
        decision: 'PARTIAL',
        intakeNotes: 'Caps and labels removed',
        receivedAt: day(-4, 16),
        isSample: true,
        createdAt: day(-5, 15),
        updatedAt: day(-4, 16),
      }),
      members: [r8],
    });
    const n9 = (typeSeq.get('PET') ?? 0) + 1;
    typeSeq.set('PET', n9);
    batchDrafts.push({
      b: m.create(Batch, {
        code: `PX-PET-${String(n9).padStart(4, '0')}-S`,
        qrToken: randomBytes(18).toString('base64url'),
        collectorId: ecoloop.id,
        plasticType: 'PET',
        totalKg: 63.1,
        recyclerId: plantx.id,
        status: 'RECYCLED',
        dispatchedAt: day(-7, 10),
        verifiedType: 'PET',
        receivedKg: 62.8,
        acceptedKg: 62.8,
        qualityGrade: 'A',
        contaminationPct: 1.1,
        decision: 'ACCEPTED',
        receivedAt: day(-7, 15),
        outputKg: 57.9,
        recycledAt: day(-4, 12),
        isSample: true,
        createdAt: day(-8, 16),
        updatedAt: day(-4, 12),
      }),
      members: [r9],
    });

    // ------------------------------------------------ persist listings
    let classifications = 0;
    for (const d of drafts) {
      const c = await m.save(d.c);
      classifications++;
      d.l.classificationId = c.id;
      const t = d.timeline;
      if (t.requested) d.l.requestedAt = t.requested;
      if (t.accepted) d.l.acceptedAt = t.accepted;
      if (t.scheduled && (!t.collected || t.scheduled <= now)) d.l.scheduledFor = t.scheduled;
      if (t.collected && t.collected <= now) {
        d.l.collectedAt = t.collected;
        d.l.weightVariancePct = round(((d.l.actualKg! - d.l.estimatedKg) / d.l.estimatedKg) * 100, 1);
      } else {
        d.l.actualKg = null;
      }
      if (d.declinedBy) d.l.declinedCollectorIds = [d.declinedBy.id];
      d.l.status = t.cancelled
        ? 'CANCELLED'
        : d.l.collectedAt
          ? 'COLLECTED'
          : t.scheduled
            ? 'SCHEDULED'
            : t.accepted
              ? 'ACCEPTED'
              : t.requested
                ? 'REQUESTED'
                : 'LISTED';
      if (t.cancelled) {
        d.l.closedAt = t.cancelled;
        d.l.collectorId = null;
        d.l.requestedAt = null;
        d.l.acceptedAt = null;
        d.l.scheduledFor = null;
      }
      await m.save(d.l);

      const gen = d.gen;
      const col = d.l.collectorId ? byId.get(d.l.collectorId)! : null;
      ev(d.l.createdAt, gen, 'listing.created', {
        listingId: d.l.id,
        to: 'LISTED',
        note: `${d.l.estimatedKg} kg of ${d.l.plasticType} listed`,
        data: {
          aiStatus: 'OK',
          aiType: c.aiType,
          aiConfidence: c.aiConfidence,
          confirmedType: c.confirmedType,
          confirmedBy: c.confirmedBy,
          estimatedKg: d.l.estimatedKg,
          sample: true,
        },
      });
      if (t.cancelled) {
        ev(t.cancelled, gen, 'listing.cancel', {
          listingId: d.l.id,
          from: 'LISTED',
          to: 'CANCELLED',
          note: d.l.cancelReason ?? undefined,
        });
        continue;
      }
      if (d.declinedBy && t.requested) {
        ev(t.requested, gen, 'listing.request', {
          listingId: d.l.id,
          from: 'LISTED',
          to: 'REQUESTED',
          note: `Requested ${d.declinedBy.orgName}`,
        });
        ev(new Date(t.requested.getTime() + 2 * H), d.declinedBy, 'listing.decline', {
          listingId: d.l.id,
          from: 'REQUESTED',
          to: 'LISTED',
          note: 'Vehicle fully booked on the requested days',
        });
        if (col && t.accepted)
          ev(new Date(t.requested.getTime() + 3 * H), gen, 'listing.request', {
            listingId: d.l.id,
            from: 'LISTED',
            to: 'REQUESTED',
            note: `Requested ${col.orgName}`,
          });
      } else if (col && t.requested) {
        ev(t.requested, gen, 'listing.request', {
          listingId: d.l.id,
          from: 'LISTED',
          to: 'REQUESTED',
          note: `Requested ${col.orgName}`,
        });
      }
      if (col && t.accepted)
        ev(t.accepted, col, 'listing.accept', {
          listingId: d.l.id,
          from: 'REQUESTED',
          to: 'ACCEPTED',
          note: 'Request accepted',
        });
      if (col && t.scheduled && t.accepted) {
        ev(new Date(t.accepted.getTime() + 0.5 * H), col, 'listing.schedule', {
          listingId: d.l.id,
          from: 'ACCEPTED',
          to: 'SCHEDULED',
          note: `Scheduled for ${fmtSlot(t.scheduled)}`,
          data: { scheduledFor: t.scheduled.toISOString() },
        });
      }
      if (col && d.l.collectedAt) {
        const v = d.l.weightVariancePct!;
        ev(d.l.collectedAt, col, 'listing.collect', {
          listingId: d.l.id,
          from: 'SCHEDULED',
          to: 'COLLECTED',
          note: `Weighed ${d.l.actualKg} kg (estimate ${d.l.estimatedKg} kg, ${v > 0 ? '+' : ''}${v}%)${Math.abs(v) > 15 ? ' - exceeds 15% tolerance' : ''}`,
          data: { actualKg: d.l.actualKg, estimatedKg: d.l.estimatedKg, variancePct: v, flagged: Math.abs(v) > 15 },
        });
      }
    }

    // ------------------------------------------------ persist batches
    const rewards: Partial<RewardEntry>[] = [];
    const gradeMult: Record<QualityGrade, number> = { A: 1, B: 0.8, C: 0.5 };
    for (const { b, members } of batchDrafts) {
      await m.save(b);
      const collector = byId.get(b.collectorId)!;
      const recycler = b.recyclerId ? byId.get(b.recyclerId)! : null;
      ev(b.createdAt, collector, 'batch.created', {
        batchId: b.id,
        to: 'OPEN',
        note: `${members.length} pickup(s), ${b.totalKg} kg ${b.plasticType}. QR label issued.`,
        data: { listingCodes: members.map((d) => d.l.code), totalKg: b.totalKg },
      });
      const listingStatus = b.status === 'DISPATCHED' ? 'IN_TRANSIT' : b.status;
      for (const d of members) {
        d.l.batchId = b.id;
        d.l.status = (b.status === 'OPEN' ? 'COLLECTED' : listingStatus) as Listing['status'];
        if (b.status === 'RECYCLED') d.l.closedAt = b.recycledAt;
        if (b.status === 'REJECTED') d.l.closedAt = b.receivedAt;
        await m.save(d.l);
        ev(b.createdAt, collector, 'listing.batched', {
          listingId: d.l.id,
          batchId: b.id,
          note: `Added to batch ${b.code}`,
        });
      }
      const cascade = (at: Date, action: string, to: string, label: string, actor: User) => {
        for (const d of members)
          ev(at, actor, `listing.batch_${action}`, {
            listingId: d.l.id,
            batchId: b.id,
            to,
            note: `Batch ${b.code}: ${label}`,
          });
      };
      if (b.dispatchedAt && recycler) {
        ev(b.dispatchedAt, collector, 'batch.dispatch', {
          batchId: b.id,
          from: 'OPEN',
          to: 'DISPATCHED',
          note: `Handed over to ${recycler.orgName}`,
        });
        cascade(b.dispatchedAt, 'dispatch', 'IN_TRANSIT', 'handed over for delivery', collector);
      }
      if (b.receivedAt && recycler) {
        const mm = b.verifiedType !== b.plasticType;
        const rej = b.status === 'REJECTED';
        ev(b.receivedAt, recycler, rej ? 'batch.reject' : 'batch.receive', {
          batchId: b.id,
          from: 'DISPATCHED',
          to: rej ? 'REJECTED' : 'RECEIVED',
          note:
            `${rej ? 'Rejected' : b.decision === 'PARTIAL' ? 'Partially accepted' : 'Accepted'}: received ${b.receivedKg} kg, ` +
            (rej ? '' : `accepted ${b.acceptedKg} kg, `) +
            `grade ${b.qualityGrade}, ${b.contaminationPct}% contamination` +
            (mm ? `. TYPE MISMATCH: declared ${b.plasticType}, verified ${b.verifiedType}` : '') +
            (rej ? `. ${b.intakeNotes}` : ''),
          data: {
            verifiedType: b.verifiedType,
            receivedKg: b.receivedKg,
            acceptedKg: b.acceptedKg,
            mismatch: mm,
            decision: b.decision,
          },
        });
        cascade(
          b.receivedAt,
          rej ? 'reject' : 'receive',
          rej ? 'REJECTED' : 'RECEIVED',
          rej ? 'rejected at intake' : 'received and verified',
          recycler,
        );
      }
      if (b.recycledAt && recycler && b.status === 'RECYCLED') {
        ev(b.recycledAt, recycler, 'batch.recycle', {
          batchId: b.id,
          from: 'RECEIVED',
          to: 'RECYCLED',
          note: `Recycled output ${b.outputKg} kg (${round((b.outputKg! / b.acceptedKg!) * 100, 1)}% yield on accepted material)`,
        });
        cascade(b.recycledAt, 'recycle', 'RECYCLED', 'recycling confirmed', recycler);
        const total = members.reduce((s, d) => s + d.l.actualKg!, 0);
        const mm = b.verifiedType !== b.plasticType;
        for (const d of members) {
          const kg = round((d.l.actualKg! / total) * b.acceptedKg!, 1);
          const mult = gradeMult[b.qualityGrade!];
          rewards.push({
            userId: d.l.generatorId,
            listingId: d.l.id,
            batchId: b.id,
            points: mm ? 0 : Math.round(kg * 10 * mult),
            verifiedKg: kg,
            reason: 'verified_recycling',
            description: mm
              ? `${d.l.code}: recycler verified ${b.verifiedType}, listed as ${d.l.plasticType}. No points.`
              : `${d.l.code}: ${kg} kg verified, grade ${b.qualityGrade} (x${mult}) at 10 pts/kg`,
            at: b.recycledAt,
          });
        }
      }
    }
    for (const r of rewards) await m.save(m.create(RewardEntry, r));
    for (const e of events) await m.save(m.create(AuditEvent, e));

    // A few unread notifications so the bell is not empty.
    const notes: Array<[string, string, string, string | null]> = [
      [
        'ecoloop',
        'New pickup request',
        `Vidyanagar Institute of Technology requests a pickup of 75 kg HDPE (${r2.l.code}).`,
        `/collector/listings/${r2.l.id}`,
      ],
      [
        'plantx',
        'Batch on its way',
        `Swachh Haul Partners dispatched a PET batch of ${round(66.8 + 84.1, 1)} kg.`,
        null,
      ],
      [
        'meadows',
        'Your plastic was recycled',
        `${r9.l.code} was recycled by Plant X Circular Polymers.`,
        `/generator/listings/${r9.l.id}`,
      ],
      [
        'admin',
        'Partner awaiting verification',
        'NewLeaf Pickups registered as a collector and needs verification.',
        '/admin/partners',
      ],
    ];
    for (const [k, title, body, link] of notes) {
      await m.save(m.create(Notification, { userId: u.get(k)!.id, title, body, link, readAt: null, at: day(-1, 9) }));
    }

    return {
      users: u.size,
      listings: drafts.length,
      classifications,
      batches: batchDrafts.length,
      events: events.length,
      rewards: rewards.length,
      demoPassword: DEMO_PASSWORD,
    };
  });
}
