import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { addDays, deliveryStatusOf, orgDateOf, orgInstantAt, returnReminderOccurrences, sendByOf, weekdayOf } from '../src/index.ts';
import type { DeliveryStatus, Weekday } from '../src/index.ts';

const week: readonly Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const date = fc.integer({ min: 0, max: 2000 }).map((offset) => addDays('2025-01-01', offset));
const timeZone = fc.constantFrom('Asia/Kolkata', 'UTC', 'America/New_York', 'Europe/London', 'Pacific/Kiritimati', 'Pacific/Pago_Pago');
const workingDays = fc.subarray([...week], { minLength: 1 }).map((days) => new Set(days));

function workingDaysBetween(after: string, upTo: string, working: ReadonlySet<Weekday>): number {
  let count = 0;
  for (let day = addDays(after, 1); day <= upTo; day = addDays(day, 1)) if (working.has(weekdayOf(day))) count += 1;
  return count;
}

describe('NTF-005: return reminder properties', () => {
  it('NTF-005: one due-soon on the working day before, three overdue 1, 2 and 2 working days on, all working days', () => {
    fc.assert(
      fc.property(date, workingDays, timeZone, (endOn, working, zone) => {
        const [dueSoon, ...overdue] = returnReminderOccurrences({ endOn, workingDays: working, timeZone: zone });
        const [first, second, third] = overdue;
        if (!dueSoon || !first || !second || !third || overdue.length !== 3) return false;
        const allWorking = [dueSoon, ...overdue].every((o) => working.has(weekdayOf(o.on)));
        return (
          allWorking &&
          dueSoon.on < endOn &&
          workingDaysBetween(dueSoon.on, addDays(endOn, -1), working) === 0 &&
          workingDaysBetween(endOn, first.on, working) === 1 &&
          workingDaysBetween(first.on, second.on, working) === 2 &&
          workingDaysBetween(second.on, third.on, working) === 2
        );
      }),
    );
  });

  it('NTF-005: 09:00 org time falls on that org date and reads 09:00 there', () => {
    fc.assert(
      fc.property(date, timeZone, (on, zone) => {
        const at = orgInstantAt(on, 9, zone);
        expect(orgDateOf(at, zone)).toBe(on);
        expect(new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at)).toBe('09:00');
      }),
    );
  });

  it('NTF-005: the end of the due day is the last instant boundary of that org date', () => {
    fc.assert(
      fc.property(date, timeZone, (dueOn, zone) => {
        const end = sendByOf({ kind: 'end_of_due_day' }, { eventAt: new Date(0), dueOn, timeZone: zone });
        if (!end) return false;
        return orgDateOf(new Date(end.getTime() - 1), zone) === dueOn && orgDateOf(end, zone) === addDays(dueOn, 1);
      }),
    );
  });
});

describe('NTF-024: precedence properties', () => {
  it('NTF-024: the status does not depend on arrival order', () => {
    const status = fc.constantFrom<DeliveryStatus>('queued', 'sent', 'delivered', 'suppressed', 'failed', 'bounced');
    fc.assert(fc.property(fc.array(status), (events) => deliveryStatusOf(events) === deliveryStatusOf(events.toReversed()) && deliveryStatusOf(events) === deliveryStatusOf([...events].sort())));
  });
});
