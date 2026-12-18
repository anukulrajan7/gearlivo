import { HTTPException } from 'hono/http-exception';
import { createRoute } from '@hono/zod-openapi';
import type { OpenAPIHono } from '@hono/zod-openapi';
import { batchRequestSchema, batchResponseSchema, commandEnvelopeSchema, problemFor, problemSchema } from '@gearlivo/contracts';
import type { CommandResult, ErrorCode, FieldError } from '@gearlivo/contracts';
import type { Clock, IdGenerator } from '@gearlivo/domain';
import type pg from 'pg';
import type { Logger } from '../../logger.ts';
import type { AppEnv } from '../../pipeline/context.ts';
import { withOrgTx } from '../../pipeline/db.ts';
import type { AnyCommand } from '../../pipeline/define-command.ts';
import { defaultRateLimits, enforceLimit } from '../../pipeline/rate-limit.ts';
import type { RateLimiter, RateLimits } from '../../pipeline/rate-limit.ts';
import { findLogged, insertLogged, lockCommand } from '../../pipeline/idempotency.ts';
import type { StoredOutcome } from '../../pipeline/idempotency.ts';
import type { AuthenticatedUser } from '../identity/auth/index.ts';

// org.create and member.acceptInvite are sent by a signed-in user who has no organization yet, so they cannot use the
// staff batch route (it needs an organization). Same envelope minus org_id, same replay and hash rules (CMD-008, CMD-010).
const userEnvelopeSchema = commandEnvelopeSchema.omit({ org_id: true });

const nilUuid = '00000000-0000-0000-0000-000000000000';

export interface UserCommandDeps {
  pool: pg.Pool;
  payloadHash: (payload: unknown) => string;
  clock: Clock;
  ids: IdGenerator;
  commands: readonly AnyCommand[];
  authenticateUser: (request: Request) => Promise<AuthenticatedUser | null>;
  rateLimiter: RateLimiter;
  rateLimits?: Partial<RateLimits> | undefined;
  logger: Logger;
}

function rejection(code: ErrorCode, detail?: string, fieldErrors?: FieldError[]): StoredOutcome {
  return { status: 'rejected', code, ...(detail ? { detail } : {}), ...(fieldErrors ? { fieldErrors } : {}) };
}

async function replayFor(deps: UserCommandDeps, userId: string, commandId: string): Promise<{ outcome: StoredOutcome; payloadHash: string; type: string } | undefined> {
  const memberships = await deps.pool.query<{ result_org_id: string }>('SELECT result_org_id FROM identity.find_active_memberships($1, $2)', [userId, nilUuid]);
  for (const { result_org_id: orgId } of memberships.rows) {
    const logged = await withOrgTx(deps.pool, { orgId, userId }, (tx) => findLogged(tx, commandId));
    if (logged?.actorId === userId) return { outcome: logged.outcome, payloadHash: logged.payloadHash, type: logged.type };
  }
  return undefined;
}

async function run(deps: UserCommandDeps, userId: string, raw: unknown): Promise<{ outcome: StoredOutcome; commandId: string | null }> {
  const parsed = userEnvelopeSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      outcome: rejection('VALIDATION_FAILED', 'The command envelope is not valid', parsed.error.issues.map((issue) => ({ field: issue.path.map(String).join('.') || 'envelope', message: issue.message }))),
      commandId: null,
    };
  }
  const envelope = parsed.data;
  const commandId = envelope.command_id;
  const command = deps.commands.find((candidate) => candidate.type === envelope.type);
  if (!command) return { outcome: rejection('VALIDATION_FAILED', `Unknown command type ${envelope.type}`, [{ field: 'type', message: 'Unknown command type' }]), commandId };
  if (envelope.actor_id !== userId) return { outcome: rejection('FORBIDDEN'), commandId };
  if (envelope.schema_version > command.schemaVersion || envelope.schema_version < command.schemaVersion - 1) {
    return { outcome: rejection('UNSUPPORTED_VERSION', `Supported schema_version: ${String(command.schemaVersion - 1)} to ${String(command.schemaVersion)}`), commandId };
  }
  if (deps.payloadHash(envelope.payload) !== envelope.payload_hash) {
    return { outcome: rejection('VALIDATION_FAILED', 'payload_hash does not match the payload', [{ field: 'payload_hash', message: 'Must equal the SHA-256 of the canonical payload' }]), commandId };
  }

  const replay = await replayFor(deps, userId, commandId);
  if (replay) {
    const same = replay.payloadHash === envelope.payload_hash && replay.type === envelope.type;
    return { outcome: same ? replay.outcome : rejection('IDEMPOTENCY_KEY_REUSED', 'This command_id was already used for a different command.'), commandId };
  }

  const prepared = command.prepare(envelope.payload);
  if (!prepared.ok) return { outcome: rejection('VALIDATION_FAILED', undefined, prepared.error), commandId };

  const newOrgId = command.type === 'org.create' ? deps.ids.next() : '';
  const client = await deps.pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SELECT set_config('app.user_id', $1, true), set_config('app.org_id', $2, true)`, [userId, newOrgId]);
    await lockCommand(client, userId, commandId);
    const result = await prepared.value.run({
      tx: client,
      // The role is a placeholder: these commands have no organization role until they finish.
      actor: { userId, orgId: newOrgId, role: 'technician' },
      commandId,
      outbox: { add: () => Promise.reject(new Error('user-scope commands write no outbox events')) },
      clock: deps.clock,
      requireScope: () => false,
    });
    if (!result.ok) {
      await client.query('ROLLBACK');
      return { outcome: rejection(result.error.code, result.error.detail), commandId };
    }
    const orgId = result.value['orgId'];
    if (typeof orgId !== 'string') throw new Error(`${command.type} must return the organization id`);
    const outcome: StoredOutcome = { status: 'synced', result: result.value };
    await insertLogged(client, { ...envelope, org_id: orgId }, outcome);
    await client.query('COMMIT');
    return { outcome, commandId };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export const userCommandRoute = createRoute({
  method: 'post',
  path: '/account/commands',
  'x-route-kind': 'staff-command',
  request: { body: { content: { 'application/json': { schema: batchRequestSchema } }, required: true } },
  responses: {
    200: { description: 'One result per command, in request order. A rejected command is still a 200.', content: { 'application/json': { schema: batchResponseSchema } } },
    default: { description: 'Problem details (RFC 9457)', content: { 'application/problem+json': { schema: problemSchema } } },
  },
});

// Rejections are returned but not stored: with no organization there is no tenant row to hold them. A retry runs the rules again.
export function registerUserCommandRoute(app: OpenAPIHono<AppEnv>, deps: UserCommandDeps): void {
  app.openapi(userCommandRoute, async (c) => {
    const user = await deps.authenticateUser(c.req.raw);
    if (!user) throw new HTTPException(401);
    const limit = { ...defaultRateLimits, ...deps.rateLimits }.actorPerMinute;
    await enforceLimit(deps.rateLimiter, 'closed', deps.logger, `user:${user.userId}`, limit); // RB-17 per user, no organization yet
    const { commands } = c.req.valid('json');
    const instance = new URL(c.req.url).pathname;
    const requestId = c.get('requestId');
    const results: CommandResult[] = [];
    for (const [index, raw] of commands.entries()) {
      const { outcome, commandId } = await run(deps, user.userId, raw);
      if (outcome.status === 'synced') {
        results.push({ index, command_id: commandId ?? '', status: 'synced', result: outcome.result });
      } else {
        results.push({
          index,
          command_id: commandId,
          status: 'rejected',
          problem: problemFor(outcome.code, {
            instance: commandId ? `${instance}#${commandId}` : instance,
            requestId,
            ...(outcome.detail ? { detail: outcome.detail } : {}),
            ...(outcome.fieldErrors ? { fieldErrors: outcome.fieldErrors } : {}),
          }),
        });
      }
    }
    return c.json({ results }, 200);
  });
}
