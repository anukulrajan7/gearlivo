import type { ErrorCode, FieldError } from '@gearlivo/contracts';
import { err, ok } from '@gearlivo/domain';
import type { Clock, PermissionKey, Result } from '@gearlivo/domain';
import type { z } from 'zod';
import type { AuthenticatedActor } from './authenticator.ts';
import type { Tx } from './db.ts';

export interface DomainError {
  code: ErrorCode;
  detail?: string;
}

export type RuleResult = Result<Record<string, unknown>, DomainError>;

export interface OutboxEvent {
  topic: string;
  payload: Record<string, unknown>;
  idempotencyKey: string;
}

export interface Outbox {
  add(event: OutboxEvent): Promise<void>;
}

export interface BaseContext {
  tx: Tx;
  actor: AuthenticatedActor;
  commandId: string;
  outbox: Outbox;
  clock: Clock;
}

export interface CommandContext<I> extends BaseContext {
  input: I;
}

export interface PreparedCommand {
  run(context: BaseContext): Promise<RuleResult>;
}

export interface AnyCommand {
  readonly type: string;
  readonly permission: PermissionKey;
  readonly schemaVersion: number;
  prepare(raw: unknown): Result<PreparedCommand, FieldError[]>;
}

export interface CommandSpec<S extends z.ZodType> {
  type: string;
  permission: PermissionKey;
  schemaVersion: number;
  schema: S;
  rules: (context: CommandContext<z.output<S>>) => Promise<RuleResult>;
}

// The only way to build a write handler (STD-API-10). The pipeline order is fixed in process-command.ts.
export function defineCommand<S extends z.ZodType>(spec: CommandSpec<S>): AnyCommand {
  if (spec.permission.trim() === '') throw new Error(`Command ${spec.type} needs a permission key (STD-SEC-03)`);
  if (!Number.isInteger(spec.schemaVersion) || spec.schemaVersion < 1) throw new Error(`Command ${spec.type} needs a schemaVersion of 1 or more`);
  return {
    type: spec.type,
    permission: spec.permission,
    schemaVersion: spec.schemaVersion,
    prepare: (raw) => {
      const parsed = spec.schema.safeParse(raw);
      if (!parsed.success) {
        return err(parsed.error.issues.map((issue) => ({ field: ['payload', ...issue.path.map(String)].join('.'), message: issue.message })));
      }
      const input = parsed.data;
      return ok({ run: (base) => spec.rules({ ...base, input }) });
    },
  };
}
