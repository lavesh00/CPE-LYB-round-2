import { BadRequestException, ForbiddenException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import sharp from 'sharp';
import { Repository } from 'typeorm';
import { Actor } from '../common/domain';
import { Batch, Classification, Listing } from '../exchange/entities';
import { AI_PROVIDER, AiProvider, AiUnavailableError } from './ai.provider';
import { AiClassification, confidenceBand, reviewReasons } from './ai.validation';

/** Detects the real file type from its first bytes, ignoring the declared type. */
export function sniffImage(buf: Buffer): 'jpeg' | 'png' | 'webp' | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP')
    return 'webp';
  return null;
}

interface CachedAnswer {
  provider: string;
  model: string;
  at: string;
  latencyMs: number;
  result: AiClassification;
}

export function toClassificationDto(c: Classification) {
  return {
    id: c.id,
    status: c.status,
    error_code: c.errorCode,
    provider: c.provider,
    model: c.model,
    plastic_type: c.aiType,
    confidence: c.aiConfidence,
    confidence_band: confidenceBand(c.aiConfidence),
    visual_observations: c.observations,
    classification_reason: c.reason,
    mixed_materials: c.mixedMaterials,
    contamination_visible: c.contaminationVisible,
    review_required: c.reviewRequired,
    review_reasons: c.reviewReasons,
    confirmed_type: c.confirmedType,
    confirmed_by: c.confirmedBy,
    cached: c.cached,
    latency_ms: c.latencyMs,
    has_image: !!c.imageFile,
    is_sample: c.isSample,
    created_at: c.createdAt,
  };
}

@Injectable()
export class ClassificationService {
  private readonly logger = new Logger('Classification');
  private readonly uploadDir: string;
  private readonly cacheDir: string;
  /** Real model answers for the sample photos, shipped with the app so the demo never depends on quota. */
  private readonly demoCacheDir = path.resolve(__dirname, '..', '..', 'demo-cache');
  /** Set AI_DEMO_CACHE=false to ignore the bundled answers (the automated tests do this). */
  private readonly useDemoCache = process.env.AI_DEMO_CACHE !== 'false';
  private readonly threshold: number;

  constructor(
    @InjectRepository(Classification) private readonly repo: Repository<Classification>,
    @InjectRepository(Listing) private readonly listings: Repository<Listing>,
    @InjectRepository(Batch) private readonly batches: Repository<Batch>,
    @Inject(AI_PROVIDER) private readonly ai: AiProvider,
    config: ConfigService,
  ) {
    const storage = config.get<string>('storageDir')!;
    this.uploadDir = path.join(storage, 'uploads');
    // Real model answers keyed by image hash. Kept outside the database so a
    // demo reset does not lose them; replays are always labelled "cached".
    this.cacheDir = path.join(storage, 'ai-cache');
    fs.mkdirSync(this.uploadDir, { recursive: true });
    fs.mkdirSync(this.cacheDir, { recursive: true });
    this.threshold = config.get<number>('ai.reviewThreshold') ?? 0.8;
  }

  status() {
    const chain = (this.ai as { describe?: () => unknown }).describe?.() ?? null;
    return {
      provider: this.ai.name,
      model: this.ai.model,
      configured: this.ai.isConfigured(),
      reviewThreshold: this.threshold,
      chain,
    };
  }

  async classify(actor: Actor, original: Buffer) {
    if (!sniffImage(original)) {
      throw new BadRequestException('Upload a JPEG, PNG or WebP photo');
    }
    let normalised: Buffer;
    try {
      // Re-encoding strips EXIF (including GPS) and anything hidden in the file.
      normalised = await sharp(original, { limitInputPixels: 40_000_000 })
        .rotate()
        .resize({ width: 1280, height: 1280, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 85 })
        .toBuffer();
    } catch {
      throw new BadRequestException('This image could not be read. Try another photo.');
    }
    const sha = createHash('sha256').update(original).digest('hex');
    const fileName = `${randomUUID()}.jpg`;
    await fs.promises.writeFile(path.join(this.uploadDir, fileName), normalised);

    const row = this.repo.create({
      userId: actor.id,
      imageFile: fileName,
      imageSha256: sha,
      provider: this.ai.name,
      model: this.ai.model,
      observations: [],
      reviewReasons: [],
      confirmedType: null,
      confirmedBy: null,
      isSample: false,
    });

    const cachePath =
      [
        path.join(this.cacheDir, `${sha}.json`),
        ...(this.useDemoCache ? [path.join(this.demoCacheDir, `${sha}.json`)] : []),
      ].find((p) => fs.existsSync(p)) ?? path.join(this.cacheDir, `${sha}.json`);
    let answer: CachedAnswer | null = null;
    let cached = false;
    if (fs.existsSync(cachePath)) {
      try {
        answer = JSON.parse(await fs.promises.readFile(cachePath, 'utf8')) as CachedAnswer;
        cached = true;
      } catch {
        answer = null;
      }
    }

    if (!answer) {
      const started = Date.now();
      try {
        const out = this.ai.classifyWithModel
          ? await this.ai.classifyWithModel(normalised, 'image/jpeg')
          : { result: await this.ai.classify(normalised, 'image/jpeg'), model: this.ai.model };
        answer = {
          provider: this.ai.name,
          model: out.model,
          at: new Date().toISOString(),
          latencyMs: Date.now() - started,
          result: out.result,
        };
        await fs.promises.writeFile(cachePath, JSON.stringify(answer, null, 2));
      } catch (err) {
        const e = err instanceof AiUnavailableError ? err : new AiUnavailableError('UPSTREAM', 'AI service error');
        if (!(err instanceof AiUnavailableError)) this.logger.error(err);
        Object.assign(row, {
          status: e.code === 'INVALID_OUTPUT' ? 'INVALID' : 'UNAVAILABLE',
          errorCode: e.code,
          aiType: null,
          aiConfidence: null,
          reason: e.message,
          reviewRequired: true,
          reviewReasons: ['AI classification is unavailable. Choose the plastic type yourself.'],
          latencyMs: Date.now() - started,
          cached: false,
        });
        return toClassificationDto(await this.repo.save(row));
      }
    }

    const r = answer.result;
    Object.assign(row, {
      status: 'OK',
      errorCode: null,
      provider: answer.provider,
      model: answer.model,
      aiType: r.plastic_type,
      aiConfidence: r.confidence,
      observations: r.visual_observations,
      reason: r.classification_reason,
      mixedMaterials: r.mixed_materials,
      contaminationVisible: r.contamination_visible,
      latencyMs: answer.latencyMs,
      cached,
    });
    row.reviewReasons = reviewReasons(r, this.threshold);
    row.reviewRequired = row.reviewReasons.length > 0;
    return toClassificationDto(await this.repo.save(row));
  }

  async get(actor: Actor, id: string) {
    const c = await this.repo.findOne({ where: { id } });
    if (!c) throw new NotFoundException('Classification not found');
    if (c.userId !== actor.id && actor.role !== 'ADMIN') throw new ForbiddenException();
    return toClassificationDto(c);
  }

  /** Photo access: owner, the assigned collector or recycler, or an admin. */
  async imagePath(actor: Actor, id: string): Promise<string> {
    const c = await this.repo.findOne({ where: { id } });
    if (!c || !c.imageFile) throw new NotFoundException('No photo for this record');
    let allowed = actor.role === 'ADMIN' || c.userId === actor.id;
    if (!allowed) {
      const listing = await this.listings.findOne({ where: { classificationId: id } });
      if (listing?.collectorId === actor.id) allowed = true;
      if (!allowed && listing?.batchId) {
        const batch = await this.batches.findOne({ where: { id: listing.batchId } });
        allowed = batch?.recyclerId === actor.id;
      }
    }
    if (!allowed) throw new ForbiddenException('You do not have access to this photo');
    const p = path.join(this.uploadDir, path.basename(c.imageFile));
    if (!fs.existsSync(p)) throw new NotFoundException('Photo file is missing');
    return p;
  }
}
