import pg from 'pg';
import { PgBoss } from 'pg-boss';
import { evidenceVerifyQueue, sweepExpiredUploads, uploadCompletedTopic, verifyEvidence } from './evidence/verify.ts';
import type { EvidenceRef } from './evidence/verify.ts';
import type { EvidenceStorage } from './evidence/storage.ts';
import type { PdfRenderer } from './contract/chromium.ts';
import { contractJobKey, contractRenderQueue, contractRenderTopic, renderContract } from './contract/render.ts';
import type { ContractStorage } from './contract/storage.ts';
import type { ContractRef } from './contract/types.ts';
import { invoiceJobKey, invoiceRefFrom, invoiceRenderQueue, invoiceRenderTopic, renderInvoice } from './invoice/render.ts';
import type { InvoiceRef } from './invoice/render.ts';
import { createHealthServer } from './health.ts';
import type { Logger } from './logger.ts';
import { listPendingOutbox, outboxRelayQueue, outboxRelayQueueOptions, relayJobKey, relayOutboxRow } from './outbox-relay.ts';
import { LINK_TOPICS, RELAY_TOPICS, isEmailTopic } from './notifications.ts';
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
  /** True when LINK_SEAL_KEY is set, so link topics can be opened. Off by default: those rows stay pending instead of burning attempts. */
  linkTopics?: boolean;
  stopTimeoutMs?: number;
  /** Object storage for evidence (S2-T4). Absent: the evidence queue, the topic and the expiry sweep are off. */
  evidenceStorage?: EvidenceStorage;
  evidenceSweepSeconds?: number;
  /** Contract (S2-T10) and draft invoice (S3-T2) PDFs. Absent: both render queues are off and their topics stay pending. */
  contract?: { storage: ContractStorage; renderer: PdfRenderer; timeoutMs: number };
}

export interface RunningWorker {
  healthPort: number | undefined;
  tick(): Promise<number>;
  sweepEvidence(): Promise<number>;
  stop(): Promise<void>;
}

// pg-boss keeps its tables in schema pgboss (owned by app_user, migration 0501) and installs or upgrades them on start().
// createSchema is off because even CREATE SCHEMA IF NOT EXISTS needs CREATE on the database, which app_user must not have.
// It gets a direct connection: LISTEN/NOTIFY and session locks do not survive PgBouncer transaction mode (STD-DB-11, ADR-0010).
export async function startWorker(options: WorkerOptions): Promise<RunningWorker> {
  const { logger } = options;
  const maxAttempts = options.maxAttempts ?? 10;
  const sendable = (options.linkTopics ?? false) ? RELAY_TOPICS : RELAY_TOPICS.filter((topic) => !LINK_TOPICS.includes(topic));
  const emailTopics = (options.relayEmail ?? true) ? sendable : sendable.filter((topic) => !isEmailTopic(topic));
  const relayable = options.contract ? emailTopics : emailTopics.filter((topic) => topic !== contractRenderTopic && topic !== invoiceRenderTopic);
  const topics = options.evidenceStorage ? [...relayable, uploadCompletedTopic] : relayable;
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

  // The evidence topic is handed to the evidence-verify queue; every other topic goes to the notification port (ADR-0010).
  const port: NotificationPort = {
    deliver: async (message) => {
      if (message.topic === contractRenderTopic) {
        const rentalId = message.payload['rentalId'];
        const termsVersion = message.payload['termsVersion'];
        if (typeof rentalId !== 'string' || typeof termsVersion !== 'string') throw new Error('rental.contract.render needs rentalId and termsVersion');
        const ref: ContractRef = { orgId: message.orgId, rentalId, termsVersion };
        await boss.send(contractRenderQueue, ref, { singletonKey: contractJobKey(ref) });
        return 'delivered';
      }
      if (message.topic === invoiceRenderTopic) {
        const ref = invoiceRefFrom(message.orgId, message.payload);
        await boss.send(invoiceRenderQueue, ref, { singletonKey: invoiceJobKey(ref) });
        return 'delivered';
      }
      if (message.topic !== uploadCompletedTopic) return options.port.deliver(message);
      const evidenceId = message.payload['evidenceId'];
      if (typeof evidenceId !== 'string') throw new Error('evidence.upload_completed has no evidenceId');
      const ref: EvidenceRef = { orgId: message.orgId, evidenceId };
      await boss.send(evidenceVerifyQueue, ref, { singletonKey: `${ref.orgId}:${ref.evidenceId}` });
      return 'delivered';
    },
  };

  await boss.work<OutboxRef>(outboxRelayQueue, { batchSize: 1, pollingIntervalSeconds: 1 }, async (jobs) => {
    for (const job of jobs) {
      await relayOutboxRow({ pool, port, logger, maxAttempts }, job.data);
    }
  });

  const evidenceStorage = options.evidenceStorage;
  if (evidenceStorage) {
    await boss.createQueue(evidenceVerifyQueue, { policy: 'short', retryLimit: 5, retryDelay: 2, retryBackoff: true, expireInSeconds: Math.max(options.jobExpireSeconds ?? 300, 300) });
    await boss.work<EvidenceRef>(evidenceVerifyQueue, { batchSize: 1, pollingIntervalSeconds: 1 }, async (jobs) => {
      for (const job of jobs) {
        await verifyEvidence({ pool, storage: evidenceStorage, logger }, job.data);
      }
    });
  }

  const contract = options.contract;
  if (contract) {
    const renderQueue = {
      policy: 'short',
      retryLimit: 3,
      retryDelay: 5,
      retryBackoff: true,
      expireInSeconds: Math.max(options.jobExpireSeconds ?? 300, Math.ceil((contract.timeoutMs * 3) / 1000)),
    } as const;
    await boss.createQueue(contractRenderQueue, renderQueue);
    await boss.createQueue(invoiceRenderQueue, renderQueue);
    await boss.work<InvoiceRef>(invoiceRenderQueue, { batchSize: 1, pollingIntervalSeconds: 1 }, async (jobs) => {
      for (const job of jobs) {
        await renderInvoice({ pool, storage: contract.storage, renderer: contract.renderer, logger }, job.data);
      }
    });
    await boss.work<ContractRef>(contractRenderQueue, { batchSize: 1, pollingIntervalSeconds: 1 }, async (jobs) => {
      for (const job of jobs) {
        await renderContract({ pool, storage: contract.storage, renderer: contract.renderer, logger }, job.data);
      }
    });
  }

  const sweepEvidence = async (): Promise<number> => {
    if (!evidenceStorage || stopping) return 0;
    try {
      return await sweepExpiredUploads({ pool, storage: evidenceStorage, logger });
    } catch (error) {
      logger.error({ error }, 'evidence expiry sweep failed');
      return 0;
    }
  };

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
  const sweepTimer = evidenceStorage
    ? setInterval(() => {
        void sweepEvidence();
      }, (options.evidenceSweepSeconds ?? 300) * 1000)
    : undefined;

  const healthPort = options.healthPort === undefined ? undefined : await health.listen(options.healthPort);
  ready = true;
  logger.info({ queue: outboxRelayQueue, healthPort }, 'worker started');

  return {
    healthPort,
    tick,
    sweepEvidence,
    stop: async () => {
      if (stopping) return;
      stopping = true;
      ready = false;
      clearInterval(timer);
      if (sweepTimer) clearInterval(sweepTimer);
      await boss.stop({ graceful: true, timeout: options.stopTimeoutMs ?? 15_000 });
      await contract?.renderer.close();
      await health.close();
      await pool.end();
      logger.info({}, 'worker stopped');
    },
  };
}
