import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenAI, Schema, Type } from '@google/genai';
import { AI_TYPES } from '../common/domain';
import { validateAiOutput, AiClassification } from './ai.validation';

export class AiUnavailableError extends Error {
  constructor(
    public readonly code:
      'NOT_CONFIGURED' | 'TIMEOUT' | 'QUOTA' | 'AUTH' | 'MODEL_NOT_FOUND' | 'UPSTREAM' | 'INVALID_OUTPUT',
    message: string,
  ) {
    super(message);
  }
}

/** Any vision model that can label a photo of plastic waste. */
export interface AiProvider {
  readonly name: string;
  /** The model that answered most recently (or the first preference). */
  readonly model: string;
  isConfigured(): boolean;
  classify(image: Buffer, mimeType: string): Promise<AiClassification>;
  /** Same as classify, but also reports which model actually answered. */
  classifyWithModel?(image: Buffer, mimeType: string): Promise<{ result: AiClassification; model: string }>;
}
export const AI_PROVIDER = Symbol('AI_PROVIDER');

export const CLASSIFICATION_PROMPT = `You identify the polymer of post-consumer plastic waste from a photo, for a recycling exchange.
Classify the dominant plastic in the photo into exactly one of:
PET (resin 1: clear rigid bottles, food trays), HDPE (2: opaque rigid bottles, jerry cans, crates),
PVC (3: pipes, blister packs, cable sheathing), LDPE (4: soft film, carry bags, milk pouches, bubble wrap),
PP (5: tubs, caps, woven sacks, rigid containers), PS (6: thermocol/EPS, brittle cups and cutlery),
OTHER (7: multi-layer packaging, chips packets, mixed laminates), UNKNOWN (not plastic, unclear, or cannot tell).
Rules:
- If a resin identification code number or letters are visible, rely on them and say so in visual_observations.
- confidence is your own estimate from 0 to 1. Be conservative: use below 0.6 when the polymer cannot be told apart visually.
- Set mixed_materials true if clearly different plastics are present together.
- Set contamination_visible true if food, liquid, dirt or non-plastic items are visible.
- Set review_required true whenever you are unsure. A wrong label contaminates a recycler's batch; "UNKNOWN" is better than a guess.
- visual_observations: 2 to 5 short factual observations (shape, colour, transparency, texture, markings).
- classification_reason: one or two sentences linking the observations to the chosen type.
- Do not describe people, faces, documents or addresses even if visible.`;

const RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    plastic_type: { type: Type.STRING, enum: [...AI_TYPES] },
    confidence: { type: Type.NUMBER },
    visual_observations: { type: Type.ARRAY, items: { type: Type.STRING } },
    classification_reason: { type: Type.STRING },
    mixed_materials: { type: Type.BOOLEAN },
    contamination_visible: { type: Type.BOOLEAN },
    review_required: { type: Type.BOOLEAN },
  },
  required: [
    'plastic_type',
    'confidence',
    'visual_observations',
    'classification_reason',
    'mixed_materials',
    'contamination_visible',
    'review_required',
  ],
};

/**
 * Google Gemini vision. The API key never leaves the server.
 *
 * Free-tier quota is counted per model and per key, so one busy model should
 * not stop the app. Each request walks a list of (key, model) combinations;
 * a combination that reports "quota" is put on a short cool-down and skipped,
 * then retried later. Only when every combination is exhausted does the app
 * say "AI unavailable" and fall back to manual selection.
 */
@Injectable()
export class GeminiProvider implements AiProvider {
  readonly name = 'gemini';
  private readonly logger = new Logger('Gemini');
  private readonly keys: string[];
  private readonly models: string[];
  private readonly timeoutMs: number;
  private readonly budgetMs: number;
  private readonly cooldownMs: number;
  private readonly cooling = new Map<string, number>();
  private active = 0;
  private readonly waiters: Array<() => void> = [];
  private lastModel: string;

  constructor(config: ConfigService) {
    this.keys = config.get<string[]>('ai.geminiApiKeys') ?? [];
    this.models = config.get<string[]>('ai.models') ?? ['gemini-3.5-flash'];
    this.timeoutMs = config.get<number>('ai.timeoutMs') ?? 25000;
    this.budgetMs = config.get<number>('ai.budgetMs') ?? 55000;
    this.cooldownMs = config.get<number>('ai.cooldownMs') ?? 60000;
    this.lastModel = this.models[0];
  }

  get model() {
    return this.lastModel;
  }

  isConfigured() {
    return this.keys.length > 0;
  }

  /** Describes the fallback chain without revealing any key. */
  describe() {
    return {
      keys: this.keys.length,
      models: this.models,
      coolingNow: [...this.cooling.values()].filter((t) => t > Date.now()).length,
    };
  }

  async classify(image: Buffer, mimeType: string): Promise<AiClassification> {
    return (await this.classifyWithModel(image, mimeType)).result;
  }

  async classifyWithModel(image: Buffer, mimeType: string): Promise<{ result: AiClassification; model: string }> {
    if (!this.isConfigured()) {
      throw new AiUnavailableError('NOT_CONFIGURED', 'No GEMINI_API_KEY is configured on the server');
    }
    // At most two photos in flight at once, so a burst cannot burn the per-minute quota.
    await this.acquire();
    try {
      return await this.run(image, mimeType);
    } finally {
      this.release();
    }
  }

  private async acquire() {
    if (this.active < 2) {
      this.active++;
      return;
    }
    await new Promise<void>((resolve) => this.waiters.push(resolve));
  }

  private release() {
    const next = this.waiters.shift();
    if (next) next();
    else this.active--;
  }

  private async run(image: Buffer, mimeType: string) {
    const started = Date.now();
    const combos = this.keys.flatMap((key, k) => this.models.map((model) => ({ key, k, model, id: `${k}:${model}` })));
    let lastError: AiUnavailableError | null = null;
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

    // Up to three passes over every (key, model) combination. Quota errors put a
    // combination on cool-down; temporary overload (503) and timeouts are retried
    // after a short backoff, because preview models often recover within seconds.
    for (let round = 0; round < 3; round++) {
      let attempted = 0;
      for (const c of combos) {
        if (Date.now() - started > this.budgetMs) break;
        if ((this.cooling.get(c.id) ?? 0) > Date.now()) continue;
        attempted++;
        try {
          const remaining = this.budgetMs - (Date.now() - started);
          const result = await this.call(
            c.key,
            c.model,
            image,
            mimeType,
            Math.max(4000, Math.min(this.timeoutMs, remaining)),
          );
          this.lastModel = c.model;
          if (c.id !== combos[0].id) this.logger.log(`answered by fallback ${c.model} (key ${c.k + 1})`);
          return { result, model: c.model };
        } catch (e) {
          if (!(e instanceof AiUnavailableError)) throw e;
          lastError = e;
          if (e.code === 'QUOTA') this.cooling.set(c.id, Date.now() + this.cooldownMs);
          else if (e.code === 'MODEL_NOT_FOUND' || e.code === 'AUTH') this.cooling.set(c.id, Date.now() + 10 * 60_000);
        }
      }
      if (round === 2 || Date.now() - started > this.budgetMs) break;
      let wait: number;
      if (attempted === 0) {
        // Everything is cooling down: wait for the earliest one to reopen.
        const soonest = Math.min(...combos.map((c) => this.cooling.get(c.id) ?? Infinity));
        wait = Math.min(Math.max(soonest - Date.now(), 500), 12_000);
      } else {
        wait = 1500 * (round + 1);
      }
      if (Date.now() - started + wait > this.budgetMs) break;
      this.logger.warn(`no model answered (${lastError?.code}); retrying in ${(wait / 1000).toFixed(1)}s`);
      await sleep(wait);
    }
    throw lastError ?? new AiUnavailableError('UPSTREAM', 'AI service error');
  }

  private async call(
    apiKey: string,
    model: string,
    image: Buffer,
    mimeType: string,
    timeoutMs: number,
  ): Promise<AiClassification> {
    const ai = new GoogleGenAI({ apiKey });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await ai.models.generateContent({
        model,
        contents: [
          {
            role: 'user',
            parts: [
              { inlineData: { data: image.toString('base64'), mimeType } },
              { text: 'Classify the plastic in this photo.' },
            ],
          },
        ],
        config: {
          systemInstruction: CLASSIFICATION_PROMPT,
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
          temperature: 0,
          abortSignal: controller.signal,
        },
      });
      const text = (res.text ?? '')
        .trim()
        .replace(/^```(?:json)?/i, '')
        .replace(/```$/, '')
        .trim();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new AiUnavailableError('INVALID_OUTPUT', 'Model returned text that is not JSON');
      }
      const v = validateAiOutput(parsed);
      if (!v.ok) throw new AiUnavailableError('INVALID_OUTPUT', `Model output failed validation: ${v.error}`);
      return v.value;
    } catch (err: any) {
      if (err instanceof AiUnavailableError) throw err;
      const status = err?.status ?? err?.code;
      const msg = String(err?.message ?? err);
      if (controller.signal.aborted || err?.name === 'AbortError') {
        throw new AiUnavailableError('TIMEOUT', 'The AI service took too long to answer');
      }
      if (status === 429 || msg.includes('429') || /quota|exhausted/i.test(msg)) {
        throw new AiUnavailableError('QUOTA', 'The AI service is rate-limited right now');
      }
      if (status === 401 || status === 403 || /api key/i.test(msg)) {
        throw new AiUnavailableError('AUTH', 'AI key was rejected');
      }
      if (status === 404 || /not found|no longer available/i.test(msg)) {
        throw new AiUnavailableError('MODEL_NOT_FOUND', `Model "${model}" is not available`);
      }
      this.logger.warn(`${model}: ${msg.slice(0, 140)}`);
      throw new AiUnavailableError(
        'UPSTREAM',
        status === 503 || /high demand|overloaded/i.test(msg)
          ? 'The AI service is busy right now (high demand)'
          : 'The AI service had an error',
      );
    } finally {
      clearTimeout(timer);
    }
  }
}
