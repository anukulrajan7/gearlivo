import { formatOrgDate, formatPlainDate } from '@gearlivo/i18n';
import type { ShippedLocale } from '@gearlivo/i18n';
import { isPlainDate } from './plain-date.ts';

export function formatDay(value: string, locale: ShippedLocale, orgTimeZone: string): string {
  return isPlainDate(value) ? formatPlainDate(value, locale) : formatOrgDate(value, orgTimeZone, 'date', locale);
}
