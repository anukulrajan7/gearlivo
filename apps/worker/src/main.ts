import { createSmtpEmail } from './adapters/smtp-email.ts';
import { parseEnv } from './env.ts';
import { createLogger } from './logger.ts';
import { createNotificationPort } from './notifications.ts';
import { startWorker } from './worker.ts';

const env = parseEnv(process.env);
const logger = createLogger({ level: env.LOG_LEVEL });

const relayEmail = env.MAIL_SINK === 'mailpit';
if (!relayEmail) logger.warn({}, 'No email sender is configured: email topics stay pending in platform.outbox');
const email = createSmtpEmail({ host: env.SMTP_HOST, port: env.SMTP_PORT, from: env.MAIL_FROM });

const worker = await startWorker({
  databaseUrl: env.DATABASE_URL,
  port: createNotificationPort(email),
  logger,
  healthPort: env.PORT,
  pollSeconds: env.RELAY_POLL_SECONDS,
  batchSize: env.RELAY_BATCH_SIZE,
  maxAttempts: env.RELAY_MAX_ATTEMPTS,
  jobExpireSeconds: env.JOB_EXPIRE_SECONDS,
  superviseSeconds: env.SUPERVISE_SECONDS,
  stopTimeoutMs: env.WORKER_STOP_TIMEOUT_MS,
  relayEmail,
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
