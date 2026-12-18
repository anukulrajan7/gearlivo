import type { ErrorCode, FieldError } from '@gearlivo/contracts';
import { err, ok } from '@gearlivo/domain';
import type { Clock, PermissionKey, Result, ScopeRule } from '@gearlivo/domain';
import type { z } from 'zod';
import type { AuthenticatedActor } from './authenticator.ts';
import type { Tx } from './db.ts';

export interface DomainError {
  code: ErrorCode;
  detail?: string;
  /** Typed facts that travel with the rejection and are stored with it: conflicts and alternatives, a new preview and its delta. */
  extensions?: Record<string, unknown>;
}

export type RuleResult = Result<Record<string, unknown>, DomainError>;

// A rule result may carry one key that is returned to the caller once and never written to command_log: the full URL of a new secure link
// (LNK-001, LNK-010). The pipeline strips it before the log row is built, so a replay returns the stored result without it.
export const transientResultKey = '_transient';

export interface OutboxEvent {
  topic: string;
  payload: Record<string, unknown>;
  idempotencyKey: string;
}

export interface OutboxAddOptions {
  /** With 'ignore', a repeat of the same (org, topic, idempotencyKey) inserts nothing and add resolves false. */
  onConflict?: 'ignore';
}

export interface Outbox {
  add(event: OutboxEvent, options?: OutboxAddOptions): Promise<boolean>;
}

export interface BaseContext {
  tx: Tx;
  actor: AuthenticatedActor;
  commandId: string;
  outbox: Outbox;
  clock: Clock;
  /** The real scope check for a command that declares deferredScopes: true when the actor may act on a record assigned to assigneeId. The pipeline refuses to commit if a deferredScopes command never calls it. */
  requireScope(permission: PermissionKey, record: { assigneeId: string | null; satisfied?: readonly ScopeRule[] }): boolean;
}

export interface CommandContext<I> extends BaseContext {
  input: I;
}

export interface PreparedCommand {
  run: (context: BaseContext) => Promise<RuleResult>;
  /** Present only when the command declares onRejected. Called with a fresh transaction after the rejected one rolled back. */
  afterRejection?: ((context: BaseContext, rejection: DomainError) => Promise<DomainError | undefined>) | undefined;
}

export interface AnyCommand {
  readonly type: string;
  readonly permission: PermissionKey;
  readonly schemaVersion: number;
  /** Scope rules the pipeline treats as met at the can() step because only the handler can read the record. The handler must call context.requireScope; the pipeline rolls back and answers SCOPE_CHECK_MISSING if it did not. */
  readonly deferredScopes?: readonly ScopeRule[] | undefined;
  prepare(raw: unknown): Result<PreparedCommand, FieldError[]>;
  /** Strips personal values from the payload copy kept in command_log. The payload hash is still computed over the real payload. */
  readonly redact?: ((payload: unknown) => unknown) | undefined;
  /** Strips values from the result copy kept in command_log. The caller of the first run still gets the full result; a replay returns the stored copy. */
  readonly redactResult?: ((result: Record<string, unknown>) => Record<string, unknown>) | undefined;
}

export interface CommandSpec<S extends z.ZodType> {
  type: string;
  permission: PermissionKey;
  schemaVersion: number;
  deferredScopes?: readonly ScopeRule[] | undefined;
  schema: S;
  rules: (context: CommandContext<z.output<S>>) => Promise<RuleResult>;
  redact?: ((payload: unknown) => unknown) | undefined;
  redactResult?: ((result: Record<string, unknown>) => Record<string, unknown>) | undefined;
  /**
   * Runs after the rules rejected the command and the main transaction rolled back, in its own transaction on a fresh connection.
   * Use it for effects that must survive a rejection (a wrong-attempt counter, closing a lapsed proposal). It never runs for a
   * validation, permission or replay rejection. It may return a replacement rejection (for example RATE_LIMITED instead of OTP_INVALID).
   */
  onRejected?: ((context: CommandContext<z.output<S>>, rejection: DomainError) => Promise<DomainError | undefined>) | undefined;
}

// The only way to build a write handler (STD-API-10). The pipeline order is fixed in process-command.ts.
export function defineCommand<S extends z.ZodType>(spec: CommandSpec<S>): AnyCommand {
  if (spec.permission.trim() === '') throw new Error(`Command ${spec.type} needs a permission key (STD-SEC-03)`);
  if (!Number.isInteger(spec.schemaVersion) || spec.schemaVersion < 1) throw new Error(`Command ${spec.type} needs a schemaVersion of 1 or more`);
  return {
    type: spec.type,
    permission: spec.permission,
    schemaVersion: spec.schemaVersion,
    deferredScopes: spec.deferredScopes,
    redact: spec.redact,
    redactResult: spec.redactResult,
    prepare: (raw) => {
      const parsed = spec.schema.safeParse(raw);
      if (!parsed.success) {
        return err(parsed.error.issues.map((issue) => ({ field: ['payload', ...issue.path.map(String)].join('.'), message: issue.message })));
      }
      const input = parsed.data;
      const { onRejected } = spec;
      return ok({
        run: (base) => spec.rules({ ...base, input }),
        ...(onRejected ? { afterRejection: (base: BaseContext, rejection: DomainError) => onRejected({ ...base, input }, rejection) } : {}),
      });
    },
  };
}
