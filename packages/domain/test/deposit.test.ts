import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { MAX_LEDGER_AMOUNT_PAISE, checkDepositCollect, checkDepositReversal, checkDepositTake, depositBalance } from '../src/index.ts';
import type { DepositEntry } from '../src/index.ts';

const held = (id: string, amountPaise: bigint): DepositEntry => ({ id, type: 'deposit_held', amountPaise });

describe('GP-029..033: deposit balance in integer paise', () => {
  it('GP-029: held minus released minus adjusted is the remaining balance', () => {
    const entries: DepositEntry[] = [held('h', 1_000_000n), { id: 'r', type: 'deposit_released', amountPaise: 300_000n }, { id: 'a', type: 'deposit_adjusted', amountPaise: 120_000n }];
    expect(depositBalance(entries)).toEqual({ heldPaise: 1_000_000n, releasedPaise: 300_000n, adjustedPaise: 120_000n, remainingPaise: 580_000n });
  });

  it('GP-033: a reversal gives a release back and removes a hold', () => {
    const entries: DepositEntry[] = [
      held('h', 500n),
      { id: 'r', type: 'deposit_released', amountPaise: 500n },
      { id: 'x', type: 'reversal', amountPaise: 500n, reversesEntryId: 'r' },
    ];
    expect(depositBalance(entries).remainingPaise).toBe(500n);
    expect(depositBalance([...entries, { id: 'y', type: 'reversal', amountPaise: 500n, reversesEntryId: 'h' }]).remainingPaise).toBe(0n);
  });

  it('GP-033: a reversed adjustment gives its amount back', () => {
    const entries: DepositEntry[] = [held('h', 500n), { id: 'a', type: 'deposit_adjusted', amountPaise: 200n }, { id: 'x', type: 'reversal', amountPaise: 200n, reversesEntryId: 'a' }];
    expect(depositBalance(entries)).toEqual({ heldPaise: 500n, releasedPaise: 0n, adjustedPaise: 0n, remainingPaise: 500n });
  });

  it('RF-028: a hold cannot be reversed once releases or adjustments took more than what would stay held; releases and adjustments always can', () => {
    const spent: DepositEntry[] = [held('h', 500n), { id: 'r', type: 'deposit_released', amountPaise: 500n }];
    expect(checkDepositReversal(spent, 'h')).toBe('hold_already_spent');
    expect(checkDepositReversal(spent, 'r')).toBeUndefined();
    expect(checkDepositReversal([held('h', 500n), { id: 'a', type: 'deposit_adjusted', amountPaise: 1n }], 'h')).toBe('hold_already_spent');
    expect(checkDepositReversal([held('h', 500n)], 'h')).toBeUndefined();
    expect(checkDepositReversal([held('h', 500n), held('h2', 500n), { id: 'r', type: 'deposit_released', amountPaise: 500n }], 'h')).toBeUndefined();
    expect(checkDepositReversal(spent, 'missing')).toBeUndefined();
  });

  it('GP-032: a take of exactly the available amount is allowed and one paise more is not', () => {
    expect(checkDepositTake(580_000n, 580_000n, 0n)).toBeUndefined();
    expect(checkDepositTake(580_001n, 580_000n, 0n)).toBe('exceeds_available');
    expect(checkDepositTake(500_000n, 580_000n, 100_000n)).toBe('exceeds_available');
    expect(checkDepositTake(480_000n, 580_000n, 100_000n)).toBeUndefined();
  });

  it('GP-029: collecting stops at the expected deposit; no expectation allows nothing', () => {
    expect(checkDepositCollect(500_000n, 0n, 500_000n)).toBeUndefined();
    expect(checkDepositCollect(1n, 500_000n, 500_000n)).toBe('exceeds_available');
    expect(checkDepositCollect(1n, 0n, null)).toBe('exceeds_available');
  });

  it('RF-017: zero, negative and oversized amounts are refused', () => {
    expect(checkDepositTake(0n, 10n, 0n)).toBe('amount_not_positive');
    expect(checkDepositTake(-5n, 10n, 0n)).toBe('amount_not_positive');
    expect(checkDepositTake(MAX_LEDGER_AMOUNT_PAISE + 1n, MAX_LEDGER_AMOUNT_PAISE * 2n, 0n)).toBe('amount_too_large');
    expect(checkDepositCollect(MAX_LEDGER_AMOUNT_PAISE + 1n, 0n, MAX_LEDGER_AMOUNT_PAISE * 2n)).toBe('amount_too_large');
  });

  it('GP-032: whatever sequence of accepted takes runs, the remaining balance never goes negative', () => {
    fc.assert(
      fc.property(fc.bigInt({ min: 1n, max: MAX_LEDGER_AMOUNT_PAISE }), fc.array(fc.bigInt({ min: 1n, max: 2_000_000_000n }), { maxLength: 30 }), (total, takes) => {
        const entries: DepositEntry[] = [held('h', total)];
        takes.forEach((amount, index) => {
          const now = depositBalance(entries);
          if (checkDepositTake(amount, now.remainingPaise, 0n) === undefined) entries.push({ id: `t${String(index)}`, type: index % 2 === 0 ? 'deposit_released' : 'deposit_adjusted', amountPaise: amount });
        });
        const live = entries.filter((entry) => entry.type !== 'reversal');
        for (const [index, entry] of live.entries()) {
          if (index % 3 === 0 && checkDepositReversal(entries, entry.id) === undefined && !entries.some((other) => other.reversesEntryId === entry.id)) {
            entries.push({ id: `rev${entry.id}`, type: 'reversal', amountPaise: entry.amountPaise, reversesEntryId: entry.id });
          }
          expect(depositBalance(entries).remainingPaise).toBeGreaterThanOrEqual(0n);
        }
        const end = depositBalance(entries);
        expect(end.remainingPaise).toBeGreaterThanOrEqual(0n);
        expect(end.remainingPaise).toBeLessThanOrEqual(total);
        expect(end.heldPaise - end.releasedPaise - end.adjustedPaise).toBe(end.remainingPaise);
      }),
    );
  });
});
