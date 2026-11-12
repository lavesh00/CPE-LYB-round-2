import { AI_TYPES, AiType } from '../common/domain';

/** The structured answer we accept from any vision provider. */
export interface AiClassification {
  plastic_type: AiType;
  confidence: number;
  visual_observations: string[];
  classification_reason: string;
  mixed_materials: boolean;
  contamination_visible: boolean;
  review_required: boolean;
}

export type ValidationResult = { ok: true; value: AiClassification } | { ok: false; error: string };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Server-side check of model output. The provider's own schema mode reduces
 * malformed answers but does not remove the need to validate: anything that
 * fails here is treated as "AI unavailable", never shown as a result.
 */
export function validateAiOutput(raw: unknown): ValidationResult {
  if (!isObj(raw)) return { ok: false, error: 'not an object' };
  const type = typeof raw.plastic_type === 'string' ? raw.plastic_type.trim().toUpperCase() : '';
  if (!(AI_TYPES as readonly string[]).includes(type)) {
    return { ok: false, error: `plastic_type "${String(raw.plastic_type)}" is not allowed` };
  }
  const conf = raw.confidence;
  if (typeof conf !== 'number' || !Number.isFinite(conf) || conf < 0 || conf > 1) {
    return { ok: false, error: 'confidence must be a number between 0 and 1' };
  }
  const obs = raw.visual_observations;
  if (!Array.isArray(obs) || !obs.every((o) => typeof o === 'string')) {
    return { ok: false, error: 'visual_observations must be a list of strings' };
  }
  if (typeof raw.classification_reason !== 'string' || raw.classification_reason.trim() === '') {
    return { ok: false, error: 'classification_reason is required' };
  }
  for (const k of ['mixed_materials', 'contamination_visible', 'review_required'] as const) {
    if (typeof raw[k] !== 'boolean') return { ok: false, error: `${k} must be true or false` };
  }
  return {
    ok: true,
    value: {
      plastic_type: type as AiType,
      confidence: conf,
      visual_observations: (obs as string[])
        .map((s) => s.trim().slice(0, 200))
        .filter(Boolean)
        .slice(0, 6),
      classification_reason: (raw.classification_reason as string).trim().slice(0, 600),
      mixed_materials: raw.mixed_materials as boolean,
      contamination_visible: raw.contamination_visible as boolean,
      review_required: raw.review_required as boolean,
    },
  };
}

/**
 * Decides whether a human must choose the plastic type. The server's rule
 * overrides the model: a model saying "no review needed" is not enough.
 */
export function reviewReasons(c: AiClassification, threshold: number): string[] {
  const reasons: string[] = [];
  if (c.confidence < threshold) {
    reasons.push(
      `Model confidence ${Math.round(c.confidence * 100)}% is below the ${Math.round(threshold * 100)}% review threshold`,
    );
  }
  if (c.plastic_type === 'UNKNOWN') reasons.push('Model could not identify the plastic');
  if (c.plastic_type === 'OTHER') reasons.push('Classified as OTHER (multi-layer or unidentified resin)');
  if (c.mixed_materials) reasons.push('Photo appears to contain more than one material');
  if (c.review_required) reasons.push('Model asked for human review');
  return reasons;
}

export function confidenceBand(conf: number | null): 'HIGH' | 'MEDIUM' | 'LOW' | null {
  if (conf === null) return null;
  if (conf >= 0.8) return 'HIGH';
  if (conf >= 0.6) return 'MEDIUM';
  return 'LOW';
}
