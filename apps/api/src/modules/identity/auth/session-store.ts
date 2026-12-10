import type { Valkey } from 'iovalkey';
import type pg from 'pg';
import type { Clock } from '@gearlivo/domain';
import type { AuthConfig } from './config.ts';

export interface LiveSession {
  userId: string;
  expiresAt: number;
}

export interface SessionStore {
  findLive(sessionId: string): Promise<LiveSession | undefined>;
  touch(sessionId: string): Promise<void>;
  revoke(sessionId: string): Promise<void>;
  revokeAll(userId: string, options?: { exceptSessionId?: string }): Promise<number>;
}

const cacheKey = (sessionId: string) => `gearlivo:auth:session:${sessionId}`;
const tombstoneKey = (sessionId: string) => `gearlivo:auth:tombstone:${sessionId}`;

/**
 * Sessions live in Postgres. Valkey only caches "this session is alive" for a short time (ADR-0006).
 * Revocation order: tombstone, delete the row, drop the cache entry. A reader that cached the session
 * from a row it read before the delete then sees the tombstone and drops its own entry, so a revoke is
 * immediate even with a warm or racing cache (CMD-056).
 */
export function createSessionStore(pool: pg.Pool, valkey: Valkey, clock: Clock, config: AuthConfig): SessionStore {
  const tombstoneSeconds = config.sessionCacheSeconds + 5;

  async function readRow(sessionId: string): Promise<LiveSession | undefined> {
    const { rows } = await pool.query<{ user_id: string; expires_at: Date }>(
      'SELECT user_id, expires_at FROM identity.session WHERE id = $1 AND expires_at > $2',
      [sessionId, clock.now()],
    );
    const row = rows[0];
    return row ? { userId: row.user_id, expiresAt: row.expires_at.getTime() } : undefined;
  }

  async function findLive(sessionId: string): Promise<LiveSession | undefined> {
    const cached = await valkey.get(cacheKey(sessionId));
    if (cached !== null) {
      const parsed = JSON.parse(cached) as LiveSession;
      if (parsed.expiresAt > clock.now().getTime()) return parsed;
    }
    const live = await readRow(sessionId);
    if (!live) return undefined;
    const ttl = Math.min(config.sessionCacheSeconds, Math.floor((live.expiresAt - clock.now().getTime()) / 1000));
    if (ttl > 0) await valkey.set(cacheKey(sessionId), JSON.stringify(live), 'EX', ttl);
    if ((await valkey.exists(tombstoneKey(sessionId))) > 0) {
      await valkey.del(cacheKey(sessionId));
      return undefined;
    }
    return live;
  }

  async function touch(sessionId: string): Promise<void> {
    const now = clock.now();
    await pool.query(
      `UPDATE identity.session
          SET expires_at = $2::timestamptz + (CASE platform WHEN 'web' THEN $3::int ELSE $4::int END) * interval '1 second',
              updated_at = $2
        WHERE id = $1 AND expires_at > $2`,
      [sessionId, now, config.sessionInactivitySeconds.web, config.sessionInactivitySeconds.mobile],
    );
  }

  async function revokeIds(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    await Promise.all(ids.map((id) => valkey.set(tombstoneKey(id), '1', 'EX', tombstoneSeconds)));
    await pool.query('DELETE FROM identity.session WHERE id = ANY($1::uuid[])', [ids]);
    await valkey.del(...ids.map(cacheKey));
  }

  return {
    findLive,
    touch,
    revoke: (sessionId) => revokeIds([sessionId]),
    async revokeAll(userId, options = {}) {
      const { rows } = await pool.query<{ id: string }>('SELECT id FROM identity.session WHERE user_id = $1', [userId]);
      const ids = rows.map((r) => r.id).filter((id) => id !== options.exceptSessionId);
      await revokeIds(ids);
      return ids.length;
    },
  };
}
