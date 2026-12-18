import pg from 'pg';
import { PgBoss } from 'pg-boss';
import { createHealthServer } from './health.ts';
import type { Logger } from './logger.ts';
import { listPendingOutbox, outboxRelayQueue, outboxRelayQueueOptions, relayJobKey, relayOutboxRow } from './outbox-relay.ts';
import { RELAY_TOPICS, isEmailTopic } from './notifications.ts';
import type { OutboxRef } from './outbox-relay.ts';
import type { NotificationPort } from './ports.ts';

export interface WorkerOptions {
  databaseUrl: string;
  port: NotificationPort;
  logger: Logger;
  healthPort?: number;
  pollSeconds?: number;
  batchSize?: number;
  maxAttempts?: number;
  jobExpireSeconds?: number;
  superviseSeconds?: number;
  relayEmail?: boolean;
  stopTimeoutMs?: number;
}

export interface RunningWorker {
  healthPort: number | undefined;
  tick(): Promise<number>;
  stop(): Promise<void>;
}

// pg-boss keeps its tables in schema pgboss (owned by app_user, migration 0501) and installs or upgrades them on start().
// createSchema is off because even CREATE SCHEMA IF NOT EXISTS needs CREATE on the database, which app_user must not have.
// It gets a direct connection: LISTEN/NOTIFY and session locks do not survive PgBouncer transaction mode (STD-DB-11, ADR-0010).
export async function startWorker(options: WorkerOptions): Promise<RunningWorker> {
  const { logger } = options;
  const maxAttempts = options.maxAttempts ?? 10;
  const topics = (options.relayEmail ?? true) ? RELAY_TOPICS : RELAY_TOPICS.filter((topic) => !isEmailTopic(topic));
  const pool = new pg.Pool({ connectionString: options.databaseUrl, max: 6 });
  pool.on('error', (error) => {
    logger.error({ error }, 'idle postgres client error');
  });

  const boss = new PgBoss({
    connectionString: options.databaseUrl,
    schema: 'pgboss',
    createSchema: false,
    application_name: 'gearlivo-worker',
    // Expiry of a job whose worker died is found by the monitor pass, so both timers use one value.
    superviseIntervalSeconds: options.superviseSeconds ?? 30,
    monitorIntervalSeconds: options.superviseSeconds ?? 30,
    max: 4,
  });
  boss.on('error', (error) => {
    logger.error({ error }, 'pg-boss error');
  });

  let ready = false;
  let stopping = false;
  const health = createHealthServer(pool, { ready: () => ready });

  await boss.start();
  await boss.createQueue(outboxRelayQueue, outboxRelayQueueOptions(options.jobExpireSeconds ?? 300, maxAttempts));

  await boss.work<OutboxRef>(outboxRelayQueue, { batchSize: 1, pollingIntervalSeconds: 1 }, async (jobs) => {
    for (const job of jobs) {
      await relayOutboxRow({ pool, port: options.port, logger, maxAttempts }, job.data);
    }
  });

  let polling = false;
  const tick = async (): Promise<number> => {
    if (polling || stopping) return 0;
    polling = true;
    try {
      const refs = await listPendingOutbox(pool, { limit: options.batchSize ?? 100, maxAttempts, topics });
      for (const ref of refs) {
        await boss.send(outboxRelayQueue, ref, { singletonKey: relayJobKey(ref) });
      }
      return refs.length;
    } catch (error) {
      logger.error({ error }, 'outbox poll failed');
      return 0;
    } finally {
      polling = false;
    }
  };
  const timer = setInterval(() => {
    void tick();
  }, (options.pollSeconds ?? 2) * 1000);

  const healthPort = options.healthPort === undefined ? undefined : await health.listen(options.healthPort);
  ready = true;
  logger.info({ queue: outboxRelayQueue, healthPort }, 'worker started');

  return {
    healthPort,
    tick,
    stop: async () => {
      if (stopping) return;
      stopping = true;
      ready = false;
      clearInterval(timer);
      await boss.stop({ graceful: true, timeout: options.stopTimeoutMs ?? 15_000 });
      await health.close();
      await pool.end();
      logger.info({}, 'worker stopped');
    },
  };
}
