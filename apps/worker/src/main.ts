import { createSmtpEmail } from './adapters/smtp-email.ts';
import { createS3EvidenceStorage } from './evidence/storage.ts';
import { parseEnv } from './env.ts';
import { createLogger } from './logger.ts';
import { createNotificationPort } from './notifications.ts';
import { startWorker } from './worker.ts';

const env = parseEnv(process.env);
const logger = createLogger({ level: env.LOG_LEVEL });

const linkSealKey = env.LINK_SEAL_KEY === undefined ? undefined : Buffer.from(env.LINK_SEAL_KEY, 'base64');
if (linkSealKey === undefined) logger.warn({}, 'LINK_SEAL_KEY is not set: link emails stay pending in platform.outbox');

const relayEmail = env.MAIL_SINK === 'mailpit';
if (!relayEmail) logger.warn({}, 'No email sender is configured: email topics stay pending in platform.outbox');
const email = createSmtpEmail({ host: env.SMTP_HOST, port: env.SMTP_PORT, from: env.MAIL_FROM });

const evidenceStorage =
  env.S3_ENDPOINT && env.S3_BUCKET && env.S3_ACCESS_KEY && env.S3_SECRET_KEY
    ? createS3EvidenceStorage({ endpoint: env.S3_ENDPOINT, region: env.S3_REGION, bucket: env.S3_BUCKET, accessKeyId: env.S3_ACCESS_KEY, secretAccessKey: env.S3_SECRET_KEY, forcePathStyle: env.S3_FORCE_PATH_STYLE })
    : undefined;
if (!evidenceStorage) logger.warn({}, 'S3_* is not set: evidence verification and the expiry sweep are off');

const worker = await startWorker({
  databaseUrl: env.DATABASE_URL,
  port: createNotificationPort(email, { linkSealKey }),
  logger,
  healthPort: env.PORT,
  pollSeconds: env.RELAY_POLL_SECONDS,
  batchSize: env.RELAY_BATCH_SIZE,
  maxAttempts: env.RELAY_MAX_ATTEMPTS,
  jobExpireSeconds: env.JOB_EXPIRE_SECONDS,
  superviseSeconds: env.SUPERVISE_SECONDS,
  stopTimeoutMs: env.WORKER_STOP_TIMEOUT_MS,
  relayEmail,
  evidenceSweepSeconds: env.EVIDENCE_SWEEP_SECONDS,
  ...(evidenceStorage ? { evidenceStorage } : {}),
  linkTopics: linkSealKey !== undefined,
});

let closing = false;
function shutdown(): void {
  if (closing) return;
  closing = true;
  void worker.stop().then(
    () => {
      process.exit(0);
    },
    (error: unknown) => {
      logger.error({ error }, 'shutdown failed');
      process.exit(1);
    },
  );
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
