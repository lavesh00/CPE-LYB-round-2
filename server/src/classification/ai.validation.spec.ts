import { confidenceBand, reviewReasons, validateAiOutput } from './ai.validation';
import { sniffImage } from './classification.service';

const good = {
  plastic_type: 'PET',
  confidence: 0.91,
  visual_observations: ['Clear rigid bottle', 'Resin code 1 visible'],
  classification_reason: 'Transparent bottle with code 1.',
  mixed_materials: false,
  contamination_visible: false,
  review_required: false,
};

describe('validateAiOutput', () => {
  it('accepts a well-formed answer', () => {
    const r = validateAiOutput(good);
    expect(r.ok).toBe(true);
  });

  it.each([
    ['not an object', 'PET'],
    ['unknown type', { ...good, plastic_type: 'NYLON' }],
    ['confidence above 1', { ...good, confidence: 1.4 }],
    ['confidence as text', { ...good, confidence: 'high' }],
    ['observations not strings', { ...good, visual_observations: [1, 2] }],
    ['missing reason', { ...good, classification_reason: '' }],
    ['missing boolean', { ...good, review_required: undefined }],
  ])('rejects %s', (_, input) => {
    expect(validateAiOutput(input).ok).toBe(false);
  });

  it('normalises lower-case types and trims long text', () => {
    const r = validateAiOutput({ ...good, plastic_type: 'hdpe', classification_reason: 'x'.repeat(2000) });
    expect(r.ok && r.value.plastic_type).toBe('HDPE');
    expect(r.ok && r.value.classification_reason.length).toBe(600);
  });
});

describe('reviewReasons', () => {
  const v = (o: object) => {
    const r = validateAiOutput({ ...good, ...o });
    if (!r.ok) throw new Error(r.error);
    return r.value;
  };
  it('needs no review for a confident single-material answer', () => {
    expect(reviewReasons(v({}), 0.8)).toEqual([]);
  });
  it('requires review below threshold even if the model says it is sure', () => {
    expect(reviewReasons(v({ confidence: 0.7, review_required: false }), 0.8)[0]).toMatch(
      /below the 80% review threshold/,
    );
  });
  it('requires review for UNKNOWN, OTHER and mixed photos', () => {
    expect(reviewReasons(v({ plastic_type: 'UNKNOWN' }), 0.8)).toContain('Model could not identify the plastic');
    expect(reviewReasons(v({ plastic_type: 'OTHER' }), 0.8).length).toBe(1);
    expect(reviewReasons(v({ mixed_materials: true }), 0.8)).toContain(
      'Photo appears to contain more than one material',
    );
  });
  it('bands confidence', () => {
    expect([confidenceBand(0.85), confidenceBand(0.6), confidenceBand(0.2), confidenceBand(null)]).toEqual([
      'HIGH',
      'MEDIUM',
      'LOW',
      null,
    ]);
  });
});

describe('sniffImage', () => {
  it('detects real image types from magic bytes and rejects others', () => {
    expect(sniffImage(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe('jpeg');
    expect(sniffImage(Buffer.from('RIFF0000WEBPVP8 '))).toBe('webp');
    expect(sniffImage(Buffer.from('%PDF-1.7 not an image'))).toBeNull();
  });
});
