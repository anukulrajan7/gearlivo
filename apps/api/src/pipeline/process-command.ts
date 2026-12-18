import { commandEnvelopeSchema, problemFor } from '@gearlivo/contracts';
import type { CommandEnvelope, CommandResult, ErrorCode, FieldError } from '@gearlivo/contracts';
import type { PermissionKey, ScopeRule } from '@gearlivo/domain';
import type { Logger } from '../logger.ts';
import type { AuthenticatedActor } from './authenticator.ts';
import { withOrgTx } from './db.ts';
import type { OrgScope, Tx } from './db.ts';
import { defaultMaxOfflineAgeMs } from './deps.ts';
import type { PipelineDeps } from './deps.ts';
import { transientResultKey } from './define-command.ts';
import type { AnyCommand, BaseContext, DomainError, PreparedCommand } from './define-command.ts';
import { findLogged, insertLogged, lockCommand, replayOutcome } from './idempotency.ts';
import type { StoredOutcome } from './idempotency.ts';

export interface RequestInfo {
  requestId: string;
  actor: AuthenticatedActor;
  instance: string;
}

class RuleRejected extends Error {
  readonly domainError: DomainError;

  constructor(domainError: DomainError) {
    super('rule rejected');
    this.domainError = domainError;
  }
}

class ScopeCheckMissing extends Error {
  constructor(readonly commandType: string) {
    super(`${commandType} declares deferredScopes but its handler never called requireScope`);
  }
}

interface Processed {
  outcome: StoredOutcome;
  replayed: boolean;
  envelope?: CommandEnvelope;
  transient?: Record<string, unknown>;
}

function reject(code: ErrorCode, detail?: string, fieldErrors?: FieldError[]): Processed {
  return { outcome: { status: 'rejected', code, ...(detail ? { detail } : {}), ...(fieldErrors ? { fieldErrors } : {}) }, replayed: false };
}

function rejected(error: DomainError): StoredOutcome {
  return { status: 'rejected', code: error.code, ...(error.detail ? { detail: error.detail } : {}), ...(error.extensions ? { extensions: error.extensions } : {}) };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function idOf(raw: unknown): string | null {
  if (typeof raw === 'object' && raw !== null && 'command_id' in raw && typeof raw.command_id === 'string') return raw.command_id;
  return null;
}

async function auditDenied(deps: PipelineDeps, request: RequestInfo, envelope: CommandEnvelope, permission: string, reason: string): Promise<void> {
  deps.trace?.('audit-denied');
  const scope: OrgScope = { orgId: request.actor.orgId, userId: request.actor.userId };
  await withOrgTx(deps.pool, scope, (tx) =>
    tx.query(
      `INSERT INTO platform.audit_log (org_id, actor_id, action, command_id, command_type, permission, reason, request_id)
       VALUES ($1, $2, 'command.denied', $3, $4, $5, $6, $7)`,
      [request.actor.orgId, request.actor.userId, envelope.command_id, envelope.type, permission, reason, request.requestId],
    ),
  );
}

// SA-050: the pipeline treats a deferred scope as met at can(); this is where the handler proves it checked. Only a passing check sets the flag.
function makeScopeGuard(deps: PipelineDeps, actor: AuthenticatedActor): { requireScope: BaseContext['requireScope']; passed: () => boolean } {
  let passed = false;
  return {
    requireScope: (permission, record) => {
      const satisfied: readonly ScopeRule[] = [...(record.assigneeId !== null && record.assigneeId === actor.userId ? (['assigned'] as const) : []), ...(record.satisfied ?? [])];
      const allowed = deps.can(actor.role, permission, { satisfied });
      if (allowed) passed = true;
      return allowed;
    },
    passed: () => passed,
  };
}

export function makeOutbox(deps: PipelineDeps, tx: Tx, actor: AuthenticatedActor, commandId: string) {
  return {
    add: async (event: { topic: string; payload: Record<string, unknown>; idempotencyKey: string }, options?: { onConflict?: 'ignore' }): Promise<boolean> => {
      deps.trace?.('tx:outbox');
      const conflict = options?.onConflict === 'ignore' ? ' ON CONFLICT (org_id, topic, idempotency_key) DO NOTHING' : '';
      const inserted = await tx.query(`INSERT INTO platform.outbox (org_id, command_id, actor_id, topic, payload, idempotency_key) VALUES ($1, $2, $3, $4, $5::jsonb, $6)${conflict}`, [
        actor.orgId,
        commandId,
        actor.userId,
        event.topic,
        JSON.stringify(event.payload),
        event.idempotencyKey,
      ]);
      return (inserted.rowCount ?? 0) > 0;
    },
  };
}

// Steps 4 and 5 of CMD-008 that need no database: version (CMD-024), age (CMD-023), hash (CMD-001), payload schema.
function validate(deps: PipelineDeps, envelope: CommandEnvelope, command: AnyCommand): { error: Processed } | { prepared: PreparedCommand } {
  const schemaVersion = command.schemaVersion;
  if (envelope.schema_version > schemaVersion || envelope.schema_version < schemaVersion - 1) {
    return { error: reject('UNSUPPORTED_VERSION', `Supported schema_version: ${String(schemaVersion - 1)} to ${String(schemaVersion)}`) };
  }
  const age = deps.clock.now().getTime() - Date.parse(envelope.client_created_at);
  if (age > (deps.maxOfflineAgeMs ?? defaultMaxOfflineAgeMs)) return { error: reject('COMMAND_EXPIRED') };
  if (deps.payloadHash(envelope.payload) !== envelope.payload_hash) {
    return { error: reject('VALIDATION_FAILED', 'payload_hash does not match the payload', [{ field: 'payload_hash', message: 'Must equal the SHA-256 of the canonical payload' }]) };
  }
  const prepared = command.prepare(envelope.payload);
  if (!prepared.ok) return { error: reject('VALIDATION_FAILED', undefined, prepared.error) };
  return { prepared: prepared.value };
}

// Settings are read only after a plain denial, so the common path costs no query. They can only widen access (WSP-065).
async function canRun(deps: PipelineDeps, scope: OrgScope, actor: AuthenticatedActor, permission: PermissionKey, deferredScopes?: readonly ScopeRule[]): Promise<boolean> {
  if (deps.can(actor.role, permission, deferredScopes ? { satisfied: deferredScopes } : undefined)) return true;
  const orgSettings = await withOrgTx(deps.pool, scope, (tx) => deps.orgSettings(actor.orgId, tx));
  return deps.can(actor.role, permission, { orgSettings });
}

async function run(deps: PipelineDeps, request: RequestInfo, raw: unknown): Promise<Processed> {
  const { actor } = request;
  const scope: OrgScope = { orgId: actor.orgId, userId: actor.userId };

  const parsed = commandEnvelopeSchema.safeParse(raw);
  if (!parsed.success) {
    return reject(
      'VALIDATION_FAILED',
      'The command envelope is not valid',
      parsed.error.issues.map((issue) => ({ field: issue.path.map(String).join('.') || 'envelope', message: issue.message })),
    );
  }
  const envelope = parsed.data;
  const done = (result: Processed): Processed => ({ ...result, envelope });

  deps.trace?.('org-check');
  if (envelope.org_id !== actor.orgId) return done(reject('ORG_MISMATCH')); // CMD-031
  const command = deps.book.get(envelope.type);
  if (!command) return done(reject('VALIDATION_FAILED', `Unknown command type ${envelope.type}`, [{ field: 'type', message: 'Unknown command type' }]));
  if (envelope.actor_id !== actor.userId) {
    await auditDenied(deps, request, envelope, command.permission, 'actor_mismatch');
    return done(reject('FORBIDDEN'));
  }

  // CMD-008 places the replay lookup before can(); a replay by another actor is rejected (STD-OQ-04 point 1).
  deps.trace?.('idempotency-lookup');
  const logged = await withOrgTx(deps.pool, scope, (tx) => findLogged(tx, envelope.command_id));
  if (logged) return done({ outcome: replayOutcome(logged, envelope, actor.userId), replayed: true });

  deps.trace?.('can');
  if (!(await canRun(deps, scope, actor, command.permission, command.deferredScopes))) {
    await auditDenied(deps, request, envelope, command.permission, 'can_denied');
    return done(reject('FORBIDDEN')); // CMD-021
  }

  deps.trace?.('validate');
  const checked = validate(deps, envelope, command);
  if ('error' in checked) return done(checked.error);

  deps.trace?.('transaction');
  try {
    return done(
      await withOrgTx(deps.pool, scope, async (tx) => {
        deps.trace?.('tx:set-context');
        await lockCommand(tx, actor.orgId, envelope.command_id);
        const again = await findLogged(tx, envelope.command_id);
        if (again) return { outcome: replayOutcome(again, envelope, actor.userId), replayed: true };
        deps.trace?.('tx:rules');
        const guard = makeScopeGuard(deps, actor);
        const result = await checked.prepared.run({
          tx,
          actor,
          commandId: envelope.command_id,
          outbox: makeOutbox(deps, tx, actor, envelope.command_id),
          clock: deps.clock,
          requireScope: guard.requireScope,
        });
        if (!result.ok) throw new RuleRejected(result.error);
        if (command.deferredScopes !== undefined && command.deferredScopes.length > 0 && !guard.passed()) throw new ScopeCheckMissing(command.type);
        deps.trace?.('tx:command-log');
        const { [transientResultKey]: transient, ...stored } = result.value;
        const outcome: StoredOutcome = { status: 'synced', result: stored };
        await insertLogged(tx, envelope, outcome, command.redact, command.redactResult);
        return { outcome, replayed: false, ...(isRecord(transient) ? { transient } : {}) };
      }),
    );
  } catch (error) {
    if (error instanceof ScopeCheckMissing) {
      deps.trace?.('tx:rollback');
      return done({ outcome: { status: 'rejected', code: 'SCOPE_CHECK_MISSING' }, replayed: false });
    }
    if (!(error instanceof RuleRejected)) throw error;
    deps.trace?.('tx:rollback');
    if (error.domainError.code === 'FORBIDDEN') await auditDenied(deps, request, envelope, command.permission, 'scope_denied');
    const after = checked.prepared.afterRejection;
    let domainError = error.domainError;
    if (after) {
      deps.trace?.('tx:on-rejected');
      const replacement = await withOrgTx(deps.pool, scope, (tx) =>
        after({ tx, actor, commandId: envelope.command_id, outbox: makeOutbox(deps, tx, actor, envelope.command_id), clock: deps.clock, requireScope: makeScopeGuard(deps, actor).requireScope }, error.domainError),
      );
      if (replacement) domainError = replacement;
    }
    const rejection = rejected(domainError);
    deps.trace?.('tx:rejection-log');
    return done(
      await withOrgTx(deps.pool, scope, async (tx) => {
        await lockCommand(tx, actor.orgId, envelope.command_id);
        const again = await findLogged(tx, envelope.command_id);
        if (again) return { outcome: replayOutcome(again, envelope, actor.userId), replayed: true };
        await insertLogged(tx, envelope, rejection, command.redact);
        return { outcome: rejection, replayed: false };
      }),
    );
  }
}

export async function processCommand(deps: PipelineDeps, logger: Logger, request: RequestInfo, index: number, raw: unknown): Promise<CommandResult> {
  const started = performance.now();
  const { outcome, replayed, envelope, transient } = await run(deps, request, raw);
  const commandId = envelope?.command_id ?? idOf(raw);
  if (outcome.status === 'rejected' && outcome.code === 'SCOPE_CHECK_MISSING') {
    logger.error(
      { request_id: request.requestId, org_id: request.actor.orgId, user_id: request.actor.userId, command_id: commandId, type: envelope?.type ?? null, code: outcome.code },
      'deferred scope check missing: handler never called requireScope; transaction rolled back',
    );
  }
  logger.info(
    {
      request_id: request.requestId,
      org_id: request.actor.orgId,
      user_id: request.actor.userId,
      command_id: commandId,
      type: envelope?.type ?? null,
      outcome: replayed ? 'replayed' : outcome.status,
      ...(outcome.status === 'rejected' ? { code: outcome.code } : {}),
      latency_ms: Math.round((performance.now() - started) * 100) / 100,
    },
    'command',
  );
  if (outcome.status === 'synced') return { index, command_id: commandId ?? '', status: 'synced', result: transient ? { ...outcome.result, ...transient } : outcome.result };
  return {
    index,
    command_id: commandId,
    status: 'rejected',
    problem: problemFor(outcome.code, {
      instance: commandId ? `${request.instance}#${commandId}` : request.instance,
      requestId: request.requestId,
      ...(outcome.detail ? { detail: outcome.detail } : {}),
      ...(outcome.fieldErrors ? { fieldErrors: outcome.fieldErrors } : {}),
      ...(outcome.extensions ? { extensions: outcome.extensions } : {}),
    }),
  };
}
