import { z } from 'zod';

const booleanFlag = (fallback: 'true' | 'false') =>
  z
    .enum(['true', 'false'])
    .default(fallback)
    .transform((value) => value === 'true');

const appVersion = z.string().regex(/^\d+\.\d+\.\d+$/, 'Use MAJOR.MINOR.PATCH');

const webOrigins = z
  .string()
  .default('')
  .transform((value) => value.split(',').map((origin) => origin.trim()).filter((origin) => origin !== ''))
  .pipe(
    z.array(
      z.string().refine((origin) => {
        try {
          const url = new URL(origin);
          return (url.protocol === 'https:' || url.protocol === 'http:') && url.origin === origin;
        } catch {
          return false;
        }
      }, 'Use origins like https://app.example.com, with no path and no trailing slash'),
    ),
  );

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
    LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
    DATABASE_URL: z.url(),
    VALKEY_URL: z.url(),
    TRUST_PROXY: booleanFlag('false'),
    TRUST_PROXY_HOPS: z.coerce.number().int().min(1).max(10).default(1),
    WEB_ORIGINS: webOrigins,
    WEB_COOKIE_SECURE: booleanFlag('true'),
    INVITE_LINK_BASE: z.url().default('http://localhost:3000/invite'),
    MIN_APP_VERSION_ANDROID: appVersion.default('0.0.0'),
    MIN_APP_VERSION_IOS: appVersion.default('0.0.0'),
    MIN_APP_VERSION_WEB: appVersion.default('0.0.0'),
    MAIL_SINK: z.enum(['none', 'mailpit']).default('none'),
    SMTP_HOST: z.string().min(1).default('localhost'),
    SMTP_PORT: z.coerce.number().int().min(1).max(65_535).default(1025),
    MAIL_FROM: z.email().default('no-reply@gearlivo.test'),
  })
  .superRefine((value, context) => {
    if (value.NODE_ENV !== 'production') return;
    if (value.MAIL_SINK === 'mailpit') context.addIssue({ code: 'custom', path: ['MAIL_SINK'], message: 'The Mailpit sink is for development and e2e only' });
    if (value.WEB_ORIGINS.some((origin) => !origin.startsWith('https://'))) context.addIssue({ code: 'custom', path: ['WEB_ORIGINS'], message: 'Production origins must use https' });
    if (!value.WEB_COOKIE_SECURE) context.addIssue({ code: 'custom', path: ['WEB_COOKIE_SECURE'], message: 'The session cookie must be Secure in production' });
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
