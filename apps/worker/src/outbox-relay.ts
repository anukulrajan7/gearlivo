import type pg from 'pg';
import { secretPayloadKeys } from './notifications.ts';
import type { NotificationPort } from './ports.ts';
import type { Logger } from './logger.ts';

export const outboxRelayQueue = 'outbox-relay';

// policy 'short' holds at most one queued job per singletonKey, so polling the same unpublished row every tick queues it once (STD-API-32).
export const outboxRelayQueueOptions = (expireInSeconds: number) =>
  ({ policy: 'short', retryLimit: 5, retryDelay: 2, retryBackoff: true, expireInSeconds }) as const;

export interface OutboxRef {
  orgId: string;
  id: string;
}

export interface RelayDeps {
  pool: pg.Pool;
  port: NotificationPort;
  logger: Logger;
}

export type RelayOutcome = 'delivered' | 'ignored' | 'already_published';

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
      `SELECT topic, payload, idempotency_key FROM platform.outbox WHERE id = $1 AND published_at IS NULL FOR UPDATE SKIP LOCKED`,
      [ref.id],
    );
    const row = claimed.rows[0];
    if (!row) {
      await client.query('COMMIT');
      return 'already_published';
    }
    const result = await deps.port.deliver({ orgId: ref.orgId, id: ref.id, topic: row.topic, payload: row.payload, idempotencyKey: row.idempotency_key });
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
  includeEmail: boolean;
}

export async function listPendingOutbox(pool: pg.Pool, options: PollOptions): Promise<OutboxRef[]> {
  const { rows } = await pool.query<{ ref_org_id: string; ref_id: string }>(
    'SELECT ref_org_id, ref_id FROM platform.pending_outbox_refs($1, $2, $3)',
    [options.limit, options.maxAttempts, options.includeEmail],
  );
  return rows.map((row) => ({ orgId: row.ref_org_id, id: row.ref_id }));
}

export const relayJobKey = (ref: OutboxRef): string => `${ref.orgId}:${ref.id}`;
