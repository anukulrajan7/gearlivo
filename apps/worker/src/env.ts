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
    RELAY_POLL_SECONDS: z.coerce.number().min(0.2).max(300).default(2),
    RELAY_BATCH_SIZE: z.coerce.number().int().min(1).max(500).default(100),
    RELAY_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(100).default(10),
    JOB_EXPIRE_SECONDS: z.coerce.number().int().min(1).max(3600).default(300),
    SUPERVISE_SECONDS: z.coerce.number().int().min(1).max(600).default(30),
    WORKER_STOP_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120_000).default(15_000),
  })
  .superRefine((value, context) => {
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
