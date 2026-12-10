import type { CanContext, Clock, OrgSettings, PermissionKey, Role } from '@gearlivo/domain';
import type pg from 'pg';
import type { Authenticator } from './authenticator.ts';
import type { CommandBook } from './command-book.ts';
import type { Trace } from './context.ts';
import type { Tx } from './db.ts';
import type { RateLimitFailMode, RateLimiter, RateLimits } from './rate-limit.ts';

export const defaultMaxOfflineAgeMs = 72 * 3_600_000;

export interface PipelineDeps {
  pool: pg.Pool;
  authenticator: Authenticator;
  book: CommandBook;
  can: (role: Role, permission: PermissionKey, context?: CanContext) => boolean;
  /** Reads the organization's settings inside its tenant transaction, for the can() cells that depend on them (WSP-065). */
  orgSettings: (orgId: string, tx: Tx) => Promise<OrgSettings>;
  payloadHash: (payload: unknown) => string;
  clock: Clock;
  rateLimiter: RateLimiter;
  rateLimits?: Partial<RateLimits> | undefined;
  rateLimitFailMode?: RateLimitFailMode | undefined;
  maxOfflineAgeMs?: number | undefined; // CMD-OQ-02 proposed default: 72 hours
  maxBodyBytes?: number | undefined;
  corsOrigins?: readonly string[] | undefined;
  trace?: Trace | undefined;
}
