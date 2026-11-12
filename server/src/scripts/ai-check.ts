import 'dotenv/config';
import { GoogleGenAI } from '@google/genai';

/**
 * `npm run ai:check` - confirms the configured Gemini models exist for this
 * API key before a demo, and shows which fallbacks are available.
 */
async function main() {
  const key = (process.env.GEMINI_API_KEYS ?? process.env.GEMINI_API_KEY ?? '').split(',')[0]?.trim();
  const wanted = (process.env.GEMINI_MODELS ?? process.env.GEMINI_MODEL ?? 'gemini-3.5-flash')
    .split(',')
    .map((m) => m.trim());
  if (!key) {
    console.error('GEMINI_API_KEY is not set in server/.env');
    process.exit(1);
  }
  const ai = new GoogleGenAI({ apiKey: key });
  const names: string[] = [];
  const pager = await ai.models.list();
  for await (const m of pager) if (m.name) names.push(m.name.replace(/^models\//, ''));
  let missing = 0;
  for (const m of wanted) {
    const ok = names.includes(m);
    if (!ok) missing++;
    console.log(`${ok ? 'AVAILABLE ' : 'NOT FOUND '} ${m}`);
  }
  console.log('Other Flash models visible to this key:');
  for (const n of names.filter((x) => /flash/i.test(x) && !wanted.includes(x)).sort()) console.log(`  ${n}`);
  process.exit(missing === wanted.length ? 2 : 0);
}
main().catch((e) => {
  console.error('Model check failed:', e?.message ?? e);
  process.exit(1);
});
