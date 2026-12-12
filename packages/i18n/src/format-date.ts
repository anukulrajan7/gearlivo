import type { ShippedLocale } from './locales.ts';

export type OrgDateStyle = 'date' | 'time' | 'dateTime';

const STYLE_OPTIONS: Record<OrgDateStyle, Intl.DateTimeFormatOptions> = {
  date: { day: 'numeric', month: 'short', year: 'numeric' },
  time: { hour: 'numeric', minute: '2-digit', hour12: true },
  dateTime: { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true },
};

const FORMATTERS = new Map<string, Intl.DateTimeFormat>();

function formatter(locale: ShippedLocale, timeZone: string, style: OrgDateStyle): Intl.DateTimeFormat {
  const id = `${locale}|${timeZone}|${style}`;
  let cached = FORMATTERS.get(id);
  if (cached === undefined) {
    cached = new Intl.DateTimeFormat(`${locale}-u-nu-latn`, { ...STYLE_OPTIONS[style], timeZone });
    FORMATTERS.set(id, cached);
  }
  return cached;
}

function tidy(text: string): string {
  return text.replace(/[  ]/g, ' ');
}

// DS-031, ADR-0016: a contractual instant is shown in the organization's IANA zone. The device zone is
// never read, so the same instant reads the same on every phone (X-5). Latin digits in every locale.
export function formatOrgDate(
  instant: Date | string,
  orgTimeZone: string,
  style: OrgDateStyle,
  locale: ShippedLocale = 'en-IN',
): string {
  const value = typeof instant === 'string' ? new Date(instant) : instant;
  return tidy(formatter(locale, orgTimeZone, style).format(value));
}

const PLAIN_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

// DS-031: a calendar date (rental start and end) has no time and never shifts, so it is formatted in UTC.
export function formatPlainDate(plainDate: string, locale: ShippedLocale = 'en-IN'): string {
  const parts = PLAIN_DATE.exec(plainDate);
  if (parts === null) throw new RangeError(`Not a calendar date (YYYY-MM-DD): ${plainDate}`);
  const year = Number(parts[1]);
  const month = Number(parts[2]);
  const day = Number(parts[3]);
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (utc.getUTCFullYear() !== year || utc.getUTCMonth() !== month - 1 || utc.getUTCDate() !== day) {
    throw new RangeError(`Not a calendar date (YYYY-MM-DD): ${plainDate}`);
  }
  return tidy(formatter(locale, 'UTC', 'date').format(utc));
}
