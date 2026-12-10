import { err, ok } from './result.ts';
import type { Err, Ok } from './result.ts';
import type { FieldError } from './spec-attributes.ts';

export const MAX_PURCHASE_COST_PAISE = 10_000_000_000;
export const MAX_WARRANTY_YEARS = 10;

export interface AssetFinancials {
  readonly purchaseDate?: string;
  readonly warrantyEnd?: string;
  readonly purchaseCostPaise?: number;
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function isRealDate(value: string): boolean {
  const match = ISO_DATE.exec(value);
  if (match === null) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function addYears(isoDate: string, years: number): string {
  const year = Number(isoDate.slice(0, 4)) + years;
  const monthDay = isoDate.slice(5);
  const clamped = monthDay === '02-29' && !isRealDate(`${String(year)}-02-29`) ? '02-28' : monthDay;
  return `${String(year).padStart(4, '0')}-${clamped}`;
}

// CAT-015. `today` is the organization-timezone date (YYYY-MM-DD) computed by the caller from its Clock.
// ISO dates compare correctly as strings.
export function validateAssetFinancials(input: AssetFinancials, today: string): Ok<AssetFinancials> | Err<readonly FieldError[]> {
  const errors: FieldError[] = [];
  const fail = (field: string): void => {
    errors.push({ field, code: 'VALIDATION_FAILED' });
  };

  const purchaseOk = input.purchaseDate === undefined || (isRealDate(input.purchaseDate) && input.purchaseDate <= today);
  if (!purchaseOk) fail('purchaseDate');

  if (input.warrantyEnd !== undefined) {
    let warrantyOk = isRealDate(input.warrantyEnd);
    if (warrantyOk && purchaseOk && input.purchaseDate !== undefined) {
      warrantyOk = input.warrantyEnd >= input.purchaseDate && input.warrantyEnd <= addYears(input.purchaseDate, MAX_WARRANTY_YEARS);
    }
    if (!warrantyOk) fail('warrantyEnd');
  }

  const cost = input.purchaseCostPaise;
  if (cost !== undefined && !(Number.isInteger(cost) && cost >= 0 && cost <= MAX_PURCHASE_COST_PAISE)) {
    fail('purchaseCostPaise');
  }

  return errors.length === 0 ? ok(input) : err(errors);
}
