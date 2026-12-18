// Calendar dates are ISO strings (YYYY-MM-DD) in the organization timezone (STD-DB-23, RF-009). No clock, no host timezone.
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

function toUtcMs(date: string): number | undefined {
  const match = ISO_DATE.exec(date);
  if (!match) return undefined;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const ms = Date.UTC(year, month - 1, day);
  const back = new Date(ms);
  if (back.getUTCFullYear() !== year || back.getUTCMonth() !== month - 1 || back.getUTCDate() !== day) return undefined;
  return ms;
}

export function isIsoDate(value: string): boolean {
  return toUtcMs(value) !== undefined;
}

function formatUtc(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Days from `from` to `to` (to − from). Both must be valid ISO dates; invalid input gives NaN. */
export function daysBetween(from: string, to: string): number {
  const a = toUtcMs(from);
  const b = toUtcMs(to);
  if (a === undefined || b === undefined) return Number.NaN;
  return Math.round((b - a) / MS_PER_DAY);
}

export function addDays(date: string, days: number): string {
  const ms = toUtcMs(date);
  return ms === undefined ? date : formatUtc(ms + days * MS_PER_DAY);
}

/** Adds calendar months and clamps to the last day of the target month (31 Jan + 1 month = 28 or 29 Feb). */
export function addMonths(date: string, months: number): string {
  const ms = toUtcMs(date);
  if (ms === undefined) return date;
  const start = new Date(ms);
  const day = start.getUTCDate();
  const firstOfTarget = Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + months, 1);
  const target = new Date(firstOfTarget);
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  return formatUtc(Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), Math.min(day, lastDay)));
}

/** The org calendar date of an instant. 2026-10-31T19:00Z in Asia/Kolkata is 2026-11-01 (RF-040). */
export function orgDateOf(instant: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(instant);
  const pick = (type: string): string => parts.find((part) => part.type === type)?.value ?? '';
  return `${pick('year')}-${pick('month')}-${pick('day')}`;
}
