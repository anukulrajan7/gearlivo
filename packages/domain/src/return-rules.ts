import { addMonths, daysBetween } from './org-date.ts';
import type { RateBasis } from './pricing.ts';

/**
 * GP-OQ-04, RF-013: whole periods in the line's basis after the inclusive contractual end date, up to the return date (or today for a line still out).
 * No cut-off hour: any return on the end date is on time, so 0. daily = days late; weekly = ceil(days / 7); monthly = the smallest k whose k-th month after the end date covers the return date.
 * Both arguments are org calendar dates (ISO strings), so the result does not depend on the host timezone.
 */
export function latePeriods(basis: RateBasis, endOn: string, returnedOn: string): number {
  const days = daysBetween(endOn, returnedOn);
  if (!Number.isFinite(days) || days <= 0) return 0;
  switch (basis) {
    case 'daily':
      return days;
    case 'weekly':
      return Math.ceil(days / 7);
    case 'monthly': {
      let periods = 1;
      while (periods < 3660 && daysBetween(addMonths(endOn, periods), returnedOn) > 0) periods += 1;
      return periods;
    }
  }
}

/**
 * GP-081, GP-OQ-25: the return time is the device scan time (already corrected by the device-to-server offset) and never later than the server commit time.
 * With no device time, or an unreadable one, it is the commit time.
 */
export function returnTime(deviceTime: Date | undefined, commitTime: Date): Date {
  if (deviceTime === undefined || Number.isNaN(deviceTime.getTime())) return commitTime;
  return deviceTime.getTime() > commitTime.getTime() ? commitTime : deviceTime;
}

export const DUE_SOON_DAYS = 7;

export type LineDueState = 'not-out' | 'returned' | 'overdue' | 'due-today' | 'due-soon' | 'later';

/**
 * GP-020, GP-051: where a rental line sits on the due list, from its end date against today's org calendar date. Overdue is an end date before today; due-soon is today up to DUE_SOON_DAYS ahead.
 * The API due route and the SDK due hook both call this one function, so a device and the server never disagree on which group a line is in.
 */
export function lineDueState(line: { readonly status: string; readonly endOn: string; readonly returnedAt: string | null }, today: string): LineDueState {
  if (line.returnedAt !== null || line.status === 'returned') return 'returned';
  if (line.status !== 'out') return 'not-out';
  const left = daysBetween(today, line.endOn);
  if (Number.isNaN(left)) return 'later';
  if (left < 0) return 'overdue';
  if (left === 0) return 'due-today';
  return left <= DUE_SOON_DAYS ? 'due-soon' : 'later';
}
