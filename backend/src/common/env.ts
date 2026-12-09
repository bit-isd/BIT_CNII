import { z } from 'zod';

const bool = (def: boolean) =>
  z
    .enum(['true', 'false', '1', '0', 'yes', 'no'])
    .optional()
    .transform((v) => (v === undefined ? def : ['true', '1', 'yes'].includes(v)));

/**
 * Build DATABASE_URL from discrete DBASE_* variables when DATABASE_URL itself is not provided.
 * This lets operators point the app at an externally hosted PostgreSQL without composing URLs by hand.
 */
export function resolveDatabaseUrl(env: NodeJS.ProcessEnv = process.env): string | undefined {
  if (env.DATABASE_URL) return env.DATABASE_URL;
  const { DBASE_USER, DBASE_PASSWORD, DBASE_NAME, DBASE_HOST } = env;
  if (!DBASE_USER || !DBASE_PASSWORD || !DBASE_NAME || !DBASE_HOST) return undefined;
  const port = env.DBASE_PORT || '5432';
  const ssl = env.DBASE_SSLMODE ? `&sslmode=${encodeURIComponent(env.DBASE_SSLMODE)}` : '';
  return (
    `postgresql://${encodeURIComponent(DBASE_USER)}:${encodeURIComponent(DBASE_PASSWORD)}` +
    `@${DBASE_HOST}:${port}/${encodeURIComponent(DBASE_NAME)}?schema=public${ssl}`
  );
}

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL (or DBASE_USER/DBASE_PASSWORD/DBASE_NAME/DBASE_HOST) is required'),
  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 characters'),
  FRONTEND_URL: z.string().url().default('http://localhost:5173'),
  /** Public base URL used in QR codes, badge links and password-reset emails. */
  PUBLIC_APP_URL: z.string().url().optional(),
  CORS_ORIGINS: z.string().optional(),
  UPLOAD_DIR: z.string().default('./uploads'),
  /**
   * Store event materials in this S3-compatible bucket (e.g. Neon Object Storage) instead of UPLOAD_DIR.
   * Uses the standard AWS_* variables below, which Neon provides.
   */
  MATERIALS_BUCKET: z.string().regex(/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/, 'MATERIALS_BUCKET must be a valid bucket name').optional(),
  AWS_ENDPOINT_URL_S3: z.string().url().optional(),
  AWS_REGION: z.string().optional(),
  AWS_ACCESS_KEY_ID: z.string().optional(),
  AWS_SECRET_ACCESS_KEY: z.string().optional(),
  UPLOAD_MAX_MB: z.coerce.number().positive().max(200).default(20),
  SESSION_IDLE_MINUTES: z.coerce.number().int().positive().default(60),
  SESSION_ABSOLUTE_HOURS: z.coerce.number().int().positive().default(12),
  LOGIN_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  LOGIN_LOCK_MINUTES: z.coerce.number().int().positive().default(15),
  /**
   * How many reverse proxies sit in front of the API: false/0 = none, true/1 = one (Nginx, Traefik),
   * 2 = two (e.g. Vercel rewrite -> Render load balancer). Used to read the client IP from X-Forwarded-For.
   */
  TRUST_PROXY: z
    .string()
    .regex(/^(true|false|yes|no|\d)$/, 'TRUST_PROXY must be true, false or a number of proxy hops (0-9)')
    .optional()
    .transform((v) => (v === undefined || v === 'false' || v === 'no' ? 0 : v === 'true' || v === 'yes' ? 1 : Number(v))),
  /**
   * Comma-separated request headers that carry the visitor's IP address, tried in order, e.g.
   * "x-vercel-forwarded-for,cf-connecting-ip" behind Vercel -> Render (Cloudflare). Leave empty elsewhere.
   */
  CLIENT_IP_HEADERS: z
    .string()
    .regex(/^[a-z0-9-]+(\s*,\s*[a-z0-9-]+)*$/i, 'CLIENT_IP_HEADERS must be a comma-separated list of header names')
    .optional()
    .transform((v) => (v ? v.split(',').map((h) => h.trim().toLowerCase()) : [])),
  ENABLE_SWAGGER: bool(false),
  COOKIE_SECURE: bool(false),
  EVENT_TIMEZONE: z.string().default('Africa/Lagos'),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  SMTP_SECURE: bool(false),
  MAIL_FROM: z.string().optional(),
  ADMIN_EMAIL: z.string().email().optional(),
  ADMIN_INITIAL_PASSWORD: z.string().optional(),
  ADMIN_FULL_NAME: z.string().optional(),
});

export type AppEnv = z.infer<typeof schema> & { PUBLIC_APP_URL: string; corsOrigins: string[] };

let cached: AppEnv | undefined;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  // docker compose passes optional settings left blank in .env as "" rather than leaving them unset;
  // treat blank values as unset so defaults and optional rules apply.
  const present = Object.fromEntries(Object.entries(source).filter(([, v]) => v !== undefined && v.trim() !== ''));
  const parsed = schema.safeParse({ ...present, DATABASE_URL: resolveDatabaseUrl(present) });
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  const env = parsed.data;
  if (env.MATERIALS_BUCKET) {
    const need = (['AWS_ENDPOINT_URL_S3', 'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY'] as const).filter((k) => !env[k]);
    if (need.length) throw new Error(`Invalid environment configuration:\n  - MATERIALS_BUCKET is set, so ${need.join(', ')} must be set too`);
  }
  if (env.NODE_ENV === 'production') {
    if (/change.?me|example|secret|^dev/i.test(env.SESSION_SECRET)) {
      throw new Error('SESSION_SECRET looks like an example value. Generate a random secret for production.');
    }
  }
  if (!process.env.DATABASE_URL) process.env.DATABASE_URL = env.DATABASE_URL; // for Prisma
  const corsOrigins = (env.CORS_ORIGINS ?? env.FRONTEND_URL)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return { ...env, PUBLIC_APP_URL: env.PUBLIC_APP_URL ?? env.FRONTEND_URL, corsOrigins };
}

export function env(): AppEnv {
  if (!cached) cached = loadEnv();
  return cached;
}

/** Test helper: forget the cached configuration. */
export function resetEnvCache(): void {
  cached = undefined;
}
