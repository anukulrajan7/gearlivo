import { formatOrgDate, formatPlainDate } from '@gearlivo/i18n';
import { useUi } from '@gearlivo/ui-web';

// Text for an ICU placeholder (for example "Since {date}"). Same formatters as OrgDate: a calendar date never shifts, an instant uses the org zone.
export function useOrgDateText(): (value: string) => string {
  const { locale, orgTimeZone } = useUi();
  return (value) => (/^\d{4}-\d{2}-\d{2}$/.test(value) ? formatPlainDate(value, locale) : formatOrgDate(value, orgTimeZone, 'date', locale));
}

// The organization's calendar day for an instant, as YYYY-MM-DD. Warranty windows are computed from this, never from the device zone.
export function isoDayIn(nowMs: number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(nowMs));
  const part = (type: string): string => parts.find((entry) => entry.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
