import type { ErrorCode, FieldError } from '@gearlivo/contracts';
import { commandRegistry } from '@gearlivo/contracts';
import { LINK_PURPOSE_CATALOG, err, ok } from '@gearlivo/domain';
import type { Clock, LinkPurpose, Result } from '@gearlivo/domain';
import type { z } from 'zod';
import type { Tx } from '../../pipeline/db.ts';
import type { DomainError, RuleResult } from '../../pipeline/define-command.ts';
import type { LinkRow } from './store.ts';

export interface LinkEffectContext<I> {
  tx: Tx;
  orgId: string;
  link: LinkRow;
  commandId: string;
  clock: Clock;
  input: I;
}

export interface LinkCommandSpec<S extends z.ZodType> {
  type: string;
  purpose: LinkPurpose;
  operation: string;
  /** Declares whether a successful run spends one use of the link (LNK-022, LNK-027). */
  consumes: boolean;
  schema: S;
  effects: (context: LinkEffectContext<z.output<S>>) => Promise<RuleResult>;
}

export interface PreparedLinkCommand {
  effects(context: Omit<LinkEffectContext<never>, 'input'>): Promise<RuleResult>;
}

export interface AnyLinkCommand {
  readonly type: string;
  readonly purpose: LinkPurpose;
  readonly operation: string;
  readonly consumes: boolean;
  /** Check 7 of LNK-023. */
  prepare(raw: unknown): Result<PreparedLinkCommand, FieldError[]>;
}

export type LinkRejection = DomainError & { code: ErrorCode };

// The one way to build a purpose endpoint (STD-API-50, LNK-022). It refuses at startup an endpoint with no registered link-api type, a purpose that is
// not in the catalog, or an operation the purpose does not list: that is the CI failure of LNT-023, raised when the module is composed.
export function defineLinkCommand<S extends z.ZodType>(spec: LinkCommandSpec<S>): AnyLinkCommand {
  if (commandRegistry[spec.type as keyof typeof commandRegistry] !== 'link-api') throw new Error(`Link command ${spec.type} is not registered as link-api`);
  if (!LINK_PURPOSE_CATALOG[spec.purpose].operations.includes(spec.operation)) throw new Error(`Link command ${spec.type}: purpose ${spec.purpose} has no operation ${spec.operation}`);
  return {
    type: spec.type,
    purpose: spec.purpose,
    operation: spec.operation,
    consumes: spec.consumes,
    prepare: (raw) => {
      const parsed = spec.schema.safeParse(raw);
      if (!parsed.success) {
        return err(parsed.error.issues.map((issue) => ({ field: ['payload', ...issue.path.map(String)].join('.'), message: issue.message })));
      }
      const input = parsed.data;
      return ok({ effects: (context) => spec.effects({ ...context, input }) });
    },
  };
}
