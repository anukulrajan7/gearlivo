const PLAIN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH = /^(\d{4})-(\d{2})$/;

const DAY_MS = 86_400_000;

function utc(value: string): number | undefined {
  const match = PLAIN.exec(value);
  if (match === null) return undefined;
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function fromMillis(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getUTCFullYear())}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function isPlainDate(value: string): boolean {
  return utc(value) !== undefined;
}

export function addDays(value: string, days: number): string {
  const ms = utc(value);
  return ms === undefined ? value : fromMillis(ms + days * DAY_MS);
}

export function monthOf(value: string): string {
  return value.slice(0, 7);
}

export function addMonths(month: string, count: number): string {
  const match = MONTH.exec(month);
  if (match === null) return month;
  return fromMillis(Date.UTC(Number(match[1]), Number(match[2]) - 1 + count, 1)).slice(0, 7);
}

export function monthDays(month: string): string[] {
  const first = utc(`${month}-01`);
  if (first === undefined) return [];
  const days: string[] = [];
  for (let ms = first; fromMillis(ms).startsWith(month); ms += DAY_MS) days.push(fromMillis(ms));
  return days;
}

export function weekdayOf(value: string): number {
  const ms = utc(value);
  return ms === undefined ? 0 : new Date(ms).getUTCDay();
}

export interface DateRange {
  start: string;
  end: string;
}

export function overlapsRange(range: DateRange, blocked: readonly DateRange[]): boolean {
  return blocked.some((b) => b.start <= range.end && range.start <= b.end);
}

export function blockedOn(day: string, blocked: readonly (DateRange & { reason?: string | undefined })[]): (DateRange & { reason?: string | undefined }) | undefined {
  return blocked.find((b) => b.start <= day && day <= b.end);
}
