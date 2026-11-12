import * as path from 'path';

const num = (v: string | undefined, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) && v !== undefined && v !== '' ? n : d;
};

export const WEAK_SECRETS = ['', 'change_me', 'change_me_in_env', 'secret'];

export default () => ({
  port: num(process.env.PORT, 3000),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  demoMode: (process.env.DEMO_MODE ?? 'true') === 'true',
  corsOrigins: (process.env.CORS_ORIGINS ?? 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  db: {
    type: process.env.DB_TYPE === 'postgres' ? 'postgres' : 'sqlite',
    sqlitePath:
      process.env.SQLITE_PATH === ':memory:'
        ? ':memory:'
        : path.resolve(process.env.SQLITE_PATH ?? path.join(process.cwd(), 'data', 'cpe.sqlite')),
    url: process.env.DATABASE_URL ?? '',
  },
  storageDir: path.resolve(process.env.STORAGE_DIR ?? path.join(process.cwd(), 'storage')),
  webDist: process.env.WEB_DIST ?? path.resolve(process.cwd(), '..', 'web', 'dist'),
  auth: {
    jwtSecret: process.env.JWT_SECRET ?? '',
    jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '8h',
  },
  ai: {
    /** One or more keys, comma separated. Extra keys add quota. */
    geminiApiKeys: (process.env.GEMINI_API_KEYS ?? process.env.GEMINI_API_KEY ?? '')
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean),
    /** Preference order. Each model has its own free-tier quota, so later ones are fallbacks. */
    models: (
      process.env.GEMINI_MODELS ??
      process.env.GEMINI_MODEL ??
      'gemini-3.5-flash-lite,gemini-3.5-flash,gemini-3.1-flash-lite-preview,gemini-flash-lite-latest,gemini-3.7-flash,gemini-3.6-flash,gemini-3.8-flash'
    )
      .split(',')
      .map((m) => m.trim())
      .filter(Boolean),
    timeoutMs: num(process.env.AI_TIMEOUT_MS, 20000),
    budgetMs: num(process.env.AI_BUDGET_MS, 40000),
    cooldownMs: num(process.env.AI_COOLDOWN_MS, 45000),
    /** Below this self-reported confidence a human must choose the type. */
    reviewThreshold: num(process.env.AI_REVIEW_THRESHOLD, 0.8),
  },
  rules: {
    /** Actual vs estimated weight difference that raises an exception. */
    weightTolerancePct: num(process.env.WEIGHT_TOLERANCE_PCT, 15),
    /** Collected material not dispatched after this many days is flagged. */
    stalledDays: num(process.env.STALLED_DAYS, 7),
    pointsPerKg: num(process.env.POINTS_PER_KG, 10),
  },
  rateLimit: {
    loginPerMinute: num(process.env.RATE_LOGIN_PER_MIN, 10),
    classifyPerMinute: num(process.env.RATE_CLASSIFY_PER_MIN, 12),
  },
});
