import { describe, expect, it } from 'vitest';
import { GATE_CLASSES, ORG_STATES, checkGateRegistry, evaluateGate, gateVerdict } from '../src/index.ts';

const EXPECTED_VERDICTS = {
  read: ['yes', 'yes', 'yes', 'yes', 'closed_only'],
  custody: ['yes', 'yes', 'yes', 'yes', 'no'],
  money: ['yes', 'yes', 'yes', 'yes', 'no'],
  growth: ['within_limits', 'within_limits', 'within_limits', 'no', 'no'],
  admin: ['yes', 'yes', 'yes', 'yes', 'no'],
  lifecycle: ['yes', 'yes', 'yes', 'yes', 'closed_only'],
} as const;

describe('lifecycle gate table', () => {
  it('WST-042: every class x state equals section 4.8 exactly', () => {
    expect(ORG_STATES).toEqual(['trial', 'active', 'past_due', 'custody_safe', 'closed']);
    expect(GATE_CLASSES).toEqual(['read', 'custody', 'money', 'growth', 'admin', 'lifecycle']);
    for (const gateClass of GATE_CLASSES) {
      ORG_STATES.forEach((state, index) => {
        expect(gateVerdict(state, gateClass), `${gateClass} in ${state}`).toBe(EXPECTED_VERDICTS[gateClass][index]);
      });
    }
  });

  it('WST-042: a command with no gate class fails the registry check', () => {
    const result = checkGateRegistry({ 'asset.update': 'admin', 'asset.create': 'growth', 'mystery.run': undefined });
    expect(result).toEqual({ ok: false, error: { code: 'GATE_CLASS_MISSING', commands: ['mystery.run'] } });
    expect(checkGateRegistry({ 'asset.update': 'admin' }).ok).toBe(true);
  });

  it('WSP-041: a blocked class is rejected with ORG_LIFECYCLE_BLOCKED naming state and class', () => {
    expect(evaluateGate('custody_safe', 'growth')).toEqual({
      ok: false,
      error: { code: 'ORG_LIFECYCLE_BLOCKED', state: 'custody_safe', gateClass: 'growth' },
    });
    expect(evaluateGate('past_due', 'growth').ok).toBe(true);
  });

  it('WSP-041: custody, money and admin are never blocked by past_due or custody_safe', () => {
    for (const state of ['past_due', 'custody_safe'] as const) {
      for (const gateClass of ['custody', 'money', 'admin'] as const) {
        expect(evaluateGate(state, gateClass).ok).toBe(true);
      }
    }
  });

  it('WSP-040: closed allows read and lifecycle only for the listed exceptions', () => {
    expect(evaluateGate('closed', 'read').ok).toBe(false);
    expect(evaluateGate('closed', 'read', { closedException: true }).ok).toBe(true);
    expect(evaluateGate('closed', 'lifecycle', { closedException: true }).ok).toBe(true);
    expect(evaluateGate('closed', 'custody', { closedException: true }).ok).toBe(false);
  });

  it('WSP-038: a demo organization has no state and is never gated', () => {
    for (const gateClass of GATE_CLASSES) {
      expect(evaluateGate(undefined, gateClass).ok).toBe(true);
    }
  });
});
