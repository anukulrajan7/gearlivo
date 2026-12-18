import { z } from 'zod';

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65_535).default(3100),
    LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
    DATABASE_URL: z.url(),
    MAIL_SINK: z.enum(['none', 'mailpit']).default('none'),
    SMTP_HOST: z.string().min(1).default('localhost'),
    SMTP_PORT: z.coerce.number().int().min(1).max(65_535).default(1025),
    MAIL_FROM: z.email().default('no-reply@gearlivo.test'),
    LINK_SEAL_KEY: z
      .string()
      .optional()
      .refine((value) => value === undefined || Buffer.from(value, 'base64').length === 32, 'Use 32 random bytes, base64 encoded'),
    RELAY_POLL_SECONDS: z.coerce.number().min(0.2).max(300).default(2),
    RELAY_BATCH_SIZE: z.coerce.number().int().min(1).max(500).default(100),
    RELAY_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(100).default(10),
    JOB_EXPIRE_SECONDS: z.coerce.number().int().min(1).max(3600).default(300),
    SUPERVISE_SECONDS: z.coerce.number().int().min(1).max(600).default(30),
    // --- evidence (S2-T4): same variables as the API. All unset: the evidence jobs are off.
    S3_ENDPOINT: z.url().optional(),
    S3_REGION: z.string().min(1).default('auto'),
    S3_BUCKET: z.string().min(1).optional(),
    S3_ACCESS_KEY: z.string().min(1).optional(),
    S3_SECRET_KEY: z.string().min(1).optional(),
    S3_FORCE_PATH_STYLE: z.enum(['true', 'false']).default('true').transform((value) => value === 'true'),
    EVIDENCE_SWEEP_SECONDS: z.coerce.number().min(1).max(86_400).default(300),
    // --- contract PDF (S2-T10): needs the S3_* variables above and a Chromium (see apps/worker/Dockerfile) ---
    CONTRACT_RENDER_TIMEOUT_MS: z.coerce.number().int().min(1000).max(300_000).default(30_000),
    CHROMIUM_EXECUTABLE_PATH: z.string().min(1).optional(),
    CHROMIUM_SANDBOX: z.enum(['true', 'false']).default('true').transform((value) => value === 'true'),
    FONTS_DIR: z.string().min(1).optional(),
    WORKER_STOP_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120_000).default(15_000),
  })
  .superRefine((value, context) => {
    const s3 = [value.S3_ENDPOINT, value.S3_BUCKET, value.S3_ACCESS_KEY, value.S3_SECRET_KEY];
    if (s3.some((part) => part !== undefined) && s3.some((part) => part === undefined)) {
      context.addIssue({ code: 'custom', path: ['S3_ENDPOINT'], message: 'Set S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY and S3_SECRET_KEY together' });
    }
    if (value.NODE_ENV === 'production' && value.MAIL_SINK === 'mailpit') {
      context.addIssue({ code: 'custom', path: ['MAIL_SINK'], message: 'The Mailpit sink is for development and e2e only' });
    }
  });

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const fields = result.error.issues.map((issue) => issue.path.join('.')).join(', ');
    throw new Error(`Invalid environment: ${fields}`);
  }
  return result.data;
}
