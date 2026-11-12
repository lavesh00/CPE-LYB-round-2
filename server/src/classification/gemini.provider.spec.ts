import { ConfigService } from '@nestjs/config';
import { AiUnavailableError, GeminiProvider } from './ai.provider';
import { AiClassification } from './ai.validation';

const answer: AiClassification = {
  plastic_type: 'PET',
  confidence: 0.9,
  visual_observations: ['clear bottle'],
  classification_reason: 'test',
  mixed_materials: false,
  contamination_visible: false,
  review_required: false,
};

function make(models: string[], keys = ['k1'], extra: Record<string, number> = {}) {
  const cfg = new ConfigService({
    ai: { geminiApiKeys: keys, models, timeoutMs: 200, budgetMs: 400, cooldownMs: 5000, ...extra },
  });
  const p = new GeminiProvider(cfg);
  const call = jest.spyOn(p as any, 'call');
  return { p, call };
}
const img = Buffer.from('x');

describe('GeminiProvider fallback chain', () => {
  it('uses the first model when it answers', async () => {
    const { p, call } = make(['m1', 'm2']);
    call.mockResolvedValueOnce(answer);
    const out = await p.classifyWithModel(img, 'image/jpeg');
    expect(out.model).toBe('m1');
    expect(call).toHaveBeenCalledTimes(1);
  });

  it('falls back to the next model on quota and remembers the cool-down', async () => {
    const { p, call } = make(['m1', 'm2']);
    call.mockImplementation(async (_k: string, model: string) => {
      if (model === 'm1') throw new AiUnavailableError('QUOTA', 'quota');
      return answer;
    });
    expect((await p.classifyWithModel(img, 'image/jpeg')).model).toBe('m2');
    call.mockClear();
    // m1 is cooling down, so the next request goes straight to m2.
    expect((await p.classifyWithModel(img, 'image/jpeg')).model).toBe('m2');
    expect(call).toHaveBeenCalledTimes(1);
    expect(call.mock.calls[0][1]).toBe('m2');
  });

  it('tries the next key when the first key is out of quota', async () => {
    const { p, call } = make(['m1'], ['k1', 'k2']);
    call.mockImplementation(async (key: string) => {
      if (key === 'k1') throw new AiUnavailableError('QUOTA', 'quota');
      return answer;
    });
    expect((await p.classifyWithModel(img, 'image/jpeg')).result.plastic_type).toBe('PET');
  });

  it('moves on after a temporary 503 and does not cool the model down', async () => {
    const { p, call } = make(['m1', 'm2']);
    call.mockImplementation(async (_k: string, model: string) => {
      if (model === 'm1') throw new AiUnavailableError('UPSTREAM', 'busy');
      return answer;
    });
    expect((await p.classifyWithModel(img, 'image/jpeg')).model).toBe('m2');
    expect(p.describe().coolingNow).toBe(0);
  });

  it('reports unavailable (never a made-up answer) when everything fails', async () => {
    const { p, call } = make(['m1', 'm2']);
    call.mockRejectedValue(new AiUnavailableError('QUOTA', 'quota'));
    await expect(p.classifyWithModel(img, 'image/jpeg')).rejects.toMatchObject({ code: 'QUOTA' });
  });

  it('refuses to run without a key', async () => {
    const { p } = make(['m1'], []);
    await expect(p.classifyWithModel(img, 'image/jpeg')).rejects.toMatchObject({ code: 'NOT_CONFIGURED' });
  });
});
