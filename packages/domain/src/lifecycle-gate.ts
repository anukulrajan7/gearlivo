import { err, ok } from './result.ts';
import type { Err, Ok } from './result.ts';

export const ORG_STATES = ['trial', 'active', 'past_due', 'custody_safe', 'closed'] as const;
export type OrgState = (typeof ORG_STATES)[number];

export const GATE_CLASSES = ['read', 'custody', 'money', 'growth', 'admin', 'lifecycle'] as const;
export type GateClass = (typeof GATE_CLASSES)[number];

export type GateVerdict = 'yes' | 'within_limits' | 'no' | 'closed_only';

// State x class table of WSP-040, columns in ORG_STATES order.
const TABLE: Record<GateClass, readonly [GateVerdict, GateVerdict, GateVerdict, GateVerdict, GateVerdict]> = {
  read: ['yes', 'yes', 'yes', 'yes', 'closed_only'],
  custody: ['yes', 'yes', 'yes', 'yes', 'no'],
  money: ['yes', 'yes', 'yes', 'yes', 'no'],
  growth: ['within_limits', 'within_limits', 'within_limits', 'no', 'no'],
  admin: ['yes', 'yes', 'yes', 'yes', 'no'],
  lifecycle: ['yes', 'yes', 'yes', 'yes', 'closed_only'],
};

export function gateVerdict(state: OrgState, gateClass: GateClass): GateVerdict {
  return TABLE[gateClass][ORG_STATES.indexOf(state)] ?? 'no';
}

export interface LifecycleBlocked {
  readonly code: 'ORG_LIFECYCLE_BLOCKED';
  readonly state: OrgState;
  readonly gateClass: GateClass;
}

export interface GateOptions {
  readonly closedException?: boolean;
}

// WSP-038: a demo organization has no state and is never gated. WSP-041: rejection names state and class.
export function evaluateGate(
  state: OrgState | undefined,
  gateClass: GateClass,
  options: GateOptions = {},
): Ok<undefined> | Err<LifecycleBlocked> {
  if (state === undefined) return ok(undefined);
  const verdict = gateVerdict(state, gateClass);
  if (verdict === 'no') return err({ code: 'ORG_LIFECYCLE_BLOCKED', state, gateClass });
  if (verdict === 'closed_only' && options.closedException !== true) {
    return err({ code: 'ORG_LIFECYCLE_BLOCKED', state, gateClass });
  }
  return ok(undefined);
}

export interface GateClassMissing {
  readonly code: 'GATE_CLASS_MISSING';
  readonly commands: readonly string[];
}

export function checkGateRegistry(
  registry: Readonly<Record<string, GateClass | undefined>>,
): Ok<undefined> | Err<GateClassMissing> {
  const commands = Object.entries(registry)
    .filter(([, gateClass]) => gateClass === undefined)
    .map(([command]) => command);
  return commands.length === 0 ? ok(undefined) : err({ code: 'GATE_CLASS_MISSING', commands });
}
