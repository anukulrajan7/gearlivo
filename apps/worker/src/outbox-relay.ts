import type pg from 'pg';
import { secretPayloadKeys } from './notifications.ts';
import type { NotificationPort } from './ports.ts';
import type { Logger } from './logger.ts';

export const outboxRelayQueue = 'outbox-relay';

// policy 'short' holds at most one queued job per singletonKey, so polling the same unpublished row every tick queues it once (STD-API-32).
// retryLimit counts retries after the first run, so maxAttempts - 1 keeps pg-boss at maxAttempts runs in total (ADR-0010).
export const outboxRelayQueueOptions = (expireInSeconds: number, maxAttempts: number) =>
  ({ policy: 'short', retryLimit: Math.max(maxAttempts - 1, 0), retryDelay: 2, retryBackoff: true, expireInSeconds }) as const;

export interface OutboxRef {
  orgId: string;
  id: string;
}

export interface RelayDeps {
  pool: pg.Pool;
  port: NotificationPort;
  logger: Logger;
  maxAttempts: number;
}

export type RelayOutcome = 'delivered' | 'ignored' | 'already_published' | 'abandoned';

interface OutboxRow {
  topic: string;
  payload: Record<string, unknown>;
  idempotency_key: string;
}

// One job per outbox row, keyed (org_id, id) (STD-API-32). The row lock is the claim: it is held from the SELECT until COMMIT, so a second
// worker skips the row (SKIP LOCKED) and a crashed worker releases it when its connection drops. Marking published happens in the same
// transaction as the claim, so a crash before COMMIT leaves the row unpublished and the retried job delivers it.
// Known window: a crash after the provider accepted the mail and before COMMIT re-sends once. Mail carries a stable Message-ID
// (outbox-<id>) so the provider or the inbox can drop the duplicate. Exactly-once is an effect of idempotent consumers (ADR-0010).
export async function relayOutboxRow(deps: RelayDeps, ref: OutboxRef): Promise<RelayOutcome> {
  const client = await deps.pool.connect();
  let delivered = false;
  try {
    await client.query('BEGIN');
    await client.query(`SELECT set_config('app.org_id', $1, true)`, [ref.orgId]);
    const claimed = await client.query<OutboxRow>(
      `SELECT topic, payload, idempotency_key FROM platform.outbox WHERE id = $1 AND published_at IS NULL AND attempts < $2 FOR UPDATE SKIP LOCKED`,
      [ref.id, deps.maxAttempts],
    );
    const row = claimed.rows[0];
    if (!row) {
      // The cap is checked here, inside the job, because a job queued before the row reached the cap (or a pg-boss retry) never goes through the poll filter.
      const capped = await client.query(`SELECT 1 FROM platform.outbox WHERE id = $1 AND published_at IS NULL AND attempts >= $2`, [ref.id, deps.maxAttempts]);
      await client.query('COMMIT');
      if (capped.rowCount === 0) return 'already_published';
      deps.logger.warn({ orgId: ref.orgId, outboxId: ref.id, maxAttempts: deps.maxAttempts }, 'outbox row abandoned: attempts cap reached, nothing sent');
      return 'abandoned';
    }
    const result = await deps.port.deliver({ orgId: ref.orgId, id: ref.id, topic: row.topic, payload: row.payload, idempotencyKey: row.idempotency_key });
    if (result === 'ignored') {
      await client.query('COMMIT');
      delivered = true;
      deps.logger.warn({ orgId: ref.orgId, outboxId: ref.id, topic: row.topic }, 'outbox row has no consumer: left pending');
      return result;
    }
    const secrets = secretPayloadKeys[row.topic] ?? [];
    await client.query(`UPDATE platform.outbox SET published_at = clock_timestamp(), payload = payload - $2::text[] WHERE id = $1`, [ref.id, secrets]);
    await client.query('COMMIT');
    delivered = true;
    deps.logger.info({ orgId: ref.orgId, outboxId: ref.id, topic: row.topic, result }, 'outbox row relayed');
    return result;
  } catch (error) {
    if (!delivered) {
      await client.query('ROLLBACK').catch(() => undefined);
      await recordFailure(deps, ref);
    }
    throw error;
  } finally {
    client.release();
  }
}

async function recordFailure(deps: RelayDeps, ref: OutboxRef): Promise<void> {
  const client = await deps.pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SELECT set_config('app.org_id', $1, true)`, [ref.orgId]);
    await client.query('UPDATE platform.outbox SET attempts = attempts + 1 WHERE id = $1 AND published_at IS NULL', [ref.id]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    deps.logger.error({ error, orgId: ref.orgId, outboxId: ref.id }, 'could not count a failed relay attempt');
  } finally {
    client.release();
  }
}

export interface PollOptions {
  limit: number;
  maxAttempts: number;
  topics: readonly string[];
}

export async function listPendingOutbox(pool: pg.Pool, options: PollOptions): Promise<OutboxRef[]> {
  const { rows } = await pool.query<{ ref_org_id: string; ref_id: string }>(
    'SELECT ref_org_id, ref_id FROM platform.pending_outbox_refs($1, $2, $3::text[])',
    [options.limit, options.maxAttempts, options.topics],
  );
  return rows.map((row) => ({ orgId: row.ref_org_id, id: row.ref_id }));
}

export const relayJobKey = (ref: OutboxRef): string => `${ref.orgId}:${ref.id}`;
