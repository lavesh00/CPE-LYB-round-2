import 'dotenv/config';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs';
import * as path from 'path';
import { createHash } from 'crypto';
import sharp from 'sharp';
import configuration from '../config/configuration';
import { AiUnavailableError, GeminiProvider } from '../classification/ai.provider';

/**
 * `npm run ai:eval` - runs the real classifier over labelled photos in
 * samples/photos/<TYPE>/ and writes accuracy and a confusion matrix to
 * docs/ai-evaluation.md. Measures the model independently of its own
 * confidence. Calls the live API: needs GEMINI_API_KEY and uses quota.
 */
async function main() {
  const root = path.resolve(__dirname, '..', '..', '..');
  const photos = path.join(root, 'samples', 'photos');
  const cfg = new ConfigService(configuration());
  const ai = new GeminiProvider(cfg);
  if (!ai.isConfigured()) throw new Error('GEMINI_API_KEY is not set');

  const demoCache = path.resolve(root, 'server', 'demo-cache');
  fs.mkdirSync(demoCache, { recursive: true });
  const rows: { file: string; truth: string; got: string; conf: number | null; ms: number; model?: string }[] = [];
  for (const truth of fs.readdirSync(photos).sort()) {
    const dir = path.join(photos, truth);
    if (!fs.statSync(dir).isDirectory()) continue;
    for (const f of fs.readdirSync(dir).filter((x) => /\.(jpe?g|png|webp)$/i.test(x))) {
      const original = fs.readFileSync(path.join(dir, f));
      const sha = createHash('sha256').update(original).digest('hex');
      const img = await sharp(original)
        .rotate()
        .resize(1280, 1280, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 85 })
        .toBuffer();
      const t0 = Date.now();
      try {
        const out = await ai.classifyWithModel(img, 'image/jpeg');
        const r = out.result;
        rows.push({
          file: `${truth}/${f}`,
          truth,
          got: r.plastic_type,
          conf: r.confidence,
          ms: Date.now() - t0,
          model: out.model,
        });
        // Real answer, kept so the demo works without quota. Always shown as "cached".
        fs.writeFileSync(
          path.join(demoCache, `${sha}.json`),
          JSON.stringify(
            {
              provider: 'gemini',
              model: out.model,
              at: new Date().toISOString(),
              latencyMs: Date.now() - t0,
              result: r,
            },
            null,
            2,
          ),
        );
      } catch (e) {
        rows.push({
          file: `${truth}/${f}`,
          truth,
          got: e instanceof AiUnavailableError ? `ERR:${e.code}` : 'ERR',
          conf: null,
          ms: Date.now() - t0,
        });
      }
      // Stay under per-minute free-tier limits.
      await new Promise((r) => setTimeout(r, Number(process.env.EVAL_PAUSE_MS ?? 4000)));
      console.log(rows[rows.length - 1]);
    }
  }
  const scored = rows.filter((r) => !r.got.startsWith('ERR'));
  const correct = scored.filter((r) => r.got === r.truth).length;
  const labels = [...new Set([...rows.map((r) => r.truth), ...scored.map((r) => r.got)])].sort();
  const high = scored.filter((r) => (r.conf ?? 0) >= 0.8);
  const lines = [
    '# AI classification evaluation',
    '',
    `- Date: ${new Date().toISOString()}`,
    `- Models that answered: ${[...new Set(scored.map((r) => r.model))].join(', ') || '-'}`,
    `- Photos: ${rows.length} (${rows.length - scored.length} errors), labelled by folder name in samples/photos`,
    `- Accuracy: ${correct}/${scored.length} = ${scored.length ? ((correct / scored.length) * 100).toFixed(1) : '-'}%`,
    `- Accuracy when confidence >= 0.80: ${high.filter((r) => r.got === r.truth).length}/${high.length}`,
    '',
    'Small sample: treat as indicative only. Photos are not the deployment distribution.',
    '',
    '## Confusion matrix (rows = true, columns = predicted)',
    '',
    `| true \\ predicted | ${labels.join(' | ')} |`,
    `|---|${labels.map(() => '---').join('|')}|`,
    ...[...new Set(rows.map((r) => r.truth))]
      .sort()
      .map(
        (t) => `| ${t} | ${labels.map((p) => scored.filter((r) => r.truth === t && r.got === p).length).join(' | ')} |`,
      ),
    '',
    '## Per photo',
    '',
    '| Photo | True | Predicted | Confidence | ms |',
    '|---|---|---|---|---|',
    ...rows.map((r) => `| ${r.file} | ${r.truth} | ${r.got} | ${r.conf ?? '-'} | ${r.ms} |`),
  ];
  const out = path.join(root, 'docs', 'ai-evaluation.md');
  fs.writeFileSync(out, lines.join('\n') + '\n');
  console.log(`Wrote ${out}`);
}
main().catch((e) => {
  console.error(e?.message ?? e);
  process.exit(1);
});
