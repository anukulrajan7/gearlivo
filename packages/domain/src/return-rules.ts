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
