import type { ShippedLocale } from './locales.ts';

interface MoneyPattern {
  symbol: string;
  minus: string;
}

// One row per locale so the five later languages (SHL-054) add a line, not a branch. All shipped
// locales use the rupee sign, Indian grouping and Latin digits (ADR-0016).
const PATTERNS: Record<ShippedLocale, MoneyPattern> = {
  'en-IN': { symbol: '₹', minus: '−' },
  'hi-IN': { symbol: '₹', minus: '−' },
};

function groupIndian(digits: string): string {
  if (digits.length <= 3) return digits;
  const head = digits.slice(0, -3);
  const tail = digits.slice(-3);
  const groups: string[] = [];
  for (let end = head.length; end > 0; end -= 2) {
    groups.unshift(head.slice(Math.max(0, end - 2), end));
  }
  return `${groups.join(',')},${tail}`;
}

// DS-030: integer arithmetic only, so amounts past 2^53 stay exact. Grouping is our own code
// because Hermes `Intl` is not trusted for it (ADR-0016).
export function formatPaise(paise: bigint, locale: ShippedLocale): string {
  const pattern = PATTERNS[locale];
  const negative = paise < 0n;
  const absolute = negative ? -paise : paise;
  const rupees = absolute / 100n;
  const rest = absolute % 100n;
  const fraction = rest < 10n ? `0${rest.toString()}` : rest.toString();
  return `${negative ? pattern.minus : ''}${pattern.symbol}${groupIndian(rupees.toString())}.${fraction}`;
}
