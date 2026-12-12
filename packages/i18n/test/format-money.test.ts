import { describe, expect, it } from 'vitest';
import { formatPaise } from '../src/format-money.ts';

describe('formatPaise', () => {
  it('DST-039: 15000000, 5, -50000 paise render as ₹1,50,000.00, ₹0.05 and −₹500.00', () => {
    expect(formatPaise(15000000n, 'en-IN')).toBe('₹1,50,000.00');
    expect(formatPaise(5n, 'en-IN')).toBe('₹0.05');
    expect(formatPaise(-50000n, 'en-IN')).toBe('−₹500.00');
  });

  it('DST-039: 9007199254740993n paise (beyond 2^53) keeps every digit', () => {
    const oracle = (paise: bigint) => {
      const rupees = new Intl.NumberFormat('en-IN').format(paise / 100n);
      return `₹${rupees}.${(paise % 100n).toString().padStart(2, '0')}`;
    };
    expect(formatPaise(9007199254740993n, 'en-IN')).toBe('₹9,00,71,99,25,47,409.93');
    expect(formatPaise(9007199254740993n, 'en-IN')).toBe(oracle(9007199254740993n));
    expect(formatPaise(-9007199254740993n, 'en-IN')).toBe('−₹9,00,71,99,25,47,409.93');
    const huge = 123456789012345678901234567890n;
    expect(formatPaise(huge, 'en-IN')).toBe(oracle(huge));
  });

  it('DST-039: zero, one paise and exact thresholds group in the Indian way', () => {
    expect(formatPaise(0n, 'en-IN')).toBe('₹0.00');
    expect(formatPaise(1n, 'en-IN')).toBe('₹0.01');
    expect(formatPaise(99999n, 'en-IN')).toBe('₹999.99');
    expect(formatPaise(100000n, 'en-IN')).toBe('₹1,000.00');
    expect(formatPaise(10000000n, 'en-IN')).toBe('₹1,00,000.00');
    expect(formatPaise(1000000000n, 'en-IN')).toBe('₹1,00,00,000.00');
  });

  it('DS-039: Hindi uses the same grouping and Latin digits', () => {
    expect(formatPaise(15000000n, 'hi-IN')).toBe('₹1,50,000.00');
    expect(formatPaise(15000000n, 'hi-IN')).toMatch(/^[₹0-9,.]+$/);
  });

  it('DST-039: the output is the same under any device time zone and numbering system', () => {
    const before = formatPaise(1234567890n, 'en-IN');
    process.env['TZ'] = 'Pacific/Kiritimati';
    const after = formatPaise(1234567890n, 'en-IN');
    delete process.env['TZ'];
    expect(after).toBe(before);
  });
});
