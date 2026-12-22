import { describe, expect, it } from 'vitest';
import {
  MAX_SEND_RETRIES,
  deliveryStatusOf,
  isPastSendBy,
  nextDeliveryStatus,
  orgInstantAt,
  planSendRetry,
  preferenceSuppression,
  resolveNoticeChannel,
  resolveNoticeLocale,
  returnReminderOccurrences,
  sendByOf,
} from '../src/index.ts';
import type { DeliveryStatus, Weekday } from '../src/index.ts';

const monToFri: ReadonlySet<Weekday> = new Set(['mon', 'tue', 'wed', 'thu', 'fri']);
const india = 'Asia/Kolkata';

describe('NTF-024 NTT-026: delivery status precedence', () => {
  const permutations = <T>(items: readonly T[]): T[][] => (items.length < 2 ? [[...items]] : items.flatMap((item, index) => permutations(items.toSpliced(index, 1)).map((rest) => [item, ...rest])));

  it('NTF-024 NTT-026: every order of sent, delivered, bounced and failed gives the same status', () => {
    for (const events of permutations<DeliveryStatus>(['sent', 'delivered', 'bounced', 'failed'])) expect(deliveryStatusOf(events)).toBe('bounced');
    for (const events of permutations<DeliveryStatus>(['sent', 'delivered', 'failed'])) expect(deliveryStatusOf(events)).toBe('failed');
  });

  it('NTF-024 NTT-026: a late sent keeps delivered, a late delivered keeps bounced', () => {
    expect(nextDeliveryStatus('delivered', 'sent')).toBe('delivered');
    expect(nextDeliveryStatus('bounced', 'delivered')).toBe('bounced');
    expect(nextDeliveryStatus('failed', 'delivered')).toBe('failed');
    expect(nextDeliveryStatus('sent', 'delivered')).toBe('delivered');
    expect(deliveryStatusOf([])).toBe('queued');
  });
});

describe('NTF-011 NTT-013: locale order', () => {
  const all = ['en-IN', 'hi-IN', 'te-IN', 'ta-IN', 'kn-IN', 'mr-IN', 'bn-IN'];

  it('NTF-011 NTT-013: contact, then org default, then en-IN', () => {
    expect(resolveNoticeLocale({ preferred: 'ta-IN', orgDefault: 'hi-IN', enabled: all })).toBe('ta-IN');
    expect(resolveNoticeLocale({ preferred: undefined, orgDefault: 'hi-IN', enabled: all })).toBe('hi-IN');
    expect(resolveNoticeLocale({ preferred: undefined, orgDefault: undefined, enabled: all })).toBe('en-IN');
    expect(resolveNoticeLocale({ preferred: 'fr-FR', orgDefault: 'hi-IN', enabled: all })).toBe('hi-IN');
  });

  it('NTF-011 NTT-013: a locale outside the enabled set falls through to the next step', () => {
    const launch = ['en-IN', 'hi-IN'];
    expect(resolveNoticeLocale({ preferred: 'ta-IN', orgDefault: 'hi-IN', enabled: launch })).toBe('hi-IN');
    expect(resolveNoticeLocale({ preferred: 'ta-IN', orgDefault: 'kn-IN', enabled: launch })).toBe('en-IN');
  });
});

describe('NTF-005: return reminder days', () => {
  const on = (endOn: string, workingDays: ReadonlySet<Weekday>) => returnReminderOccurrences({ endOn, workingDays, timeZone: india }).map((o) => [o.type, o.sequence, o.on]);

  it('NTF-005: a line ending Mon 3 Nov is reminded Fri 31 Oct, then overdue 3 times, 2 working days apart', () => {
    expect(on('2025-11-03', monToFri)).toEqual([
      ['return_due_soon', 1, '2025-10-31'],
      ['return_overdue', 1, '2025-11-04'],
      ['return_overdue', 2, '2025-11-06'],
      ['return_overdue', 3, '2025-11-10'],
    ]);
  });

  it('NTF-005: each is 09:00 in the org timezone', () => {
    const [first] = returnReminderOccurrences({ endOn: '2025-11-03', workingDays: monToFri, timeZone: india });
    expect(first?.at.toISOString()).toBe('2025-10-31T03:30:00.000Z');
    expect(orgInstantAt('2026-03-08', 9, 'America/New_York').toISOString()).toBe('2026-03-08T13:00:00.000Z');
    expect(orgInstantAt('2026-03-07', 9, 'America/New_York').toISOString()).toBe('2026-03-07T14:00:00.000Z');
  });

  it('NTF-005: with no working days, or a bad end date, nothing is scheduled', () => {
    expect(on('2025-11-03', new Set())).toEqual([]);
    expect(on('2025-02-30', monToFri)).toEqual([]);
  });
});

describe('NTF-017: send-by and retry backoff', () => {
  const eventAt = new Date('2026-12-22T10:00:00.000Z');

  it('NTF-019: an otp is past its send-by after 10 minutes', () => {
    const sendBy = sendByOf({ kind: 'after', minutes: 10 }, { eventAt });
    expect(sendBy?.toISOString()).toBe('2026-12-22T10:10:00.000Z');
    expect(isPastSendBy(new Date('2026-12-22T10:09:59.999Z'), new Date('2026-12-22T10:10:00.000Z'))).toBe(false);
    expect(isPastSendBy(new Date('2026-12-22T10:10:00.000Z'), new Date('2026-12-22T10:10:00.000Z'))).toBe(true);
  });

  it('NTF-005: the end of the due day is the next org midnight', () => {
    expect(sendByOf({ kind: 'end_of_due_day' }, { eventAt, dueOn: '2025-11-03', timeZone: india })?.toISOString()).toBe('2025-11-03T18:30:00.000Z');
  });

  it('NTF-005: where the clock skips midnight, the due day ends at the first instant of the next date', () => {
    expect(sendByOf({ kind: 'end_of_due_day' }, { eventAt, dueOn: '2026-09-05', timeZone: 'America/Santiago' })?.toISOString()).toBe('2026-09-06T04:00:00.000Z');
  });

  it('NTF-017: a rule whose fact is missing gives no send-by', () => {
    expect(sendByOf({ kind: 'end_of_due_day' }, { eventAt })).toBeUndefined();
    expect(sendByOf({ kind: 'until_link_expiry' }, { eventAt })).toBeUndefined();
    expect(sendByOf({ kind: 'until_maintenance_start' }, { eventAt })).toBeUndefined();
    expect(sendByOf({ kind: 'until_link_expiry' }, { eventAt, linkExpiresAt: eventAt })).toBe(eventAt);
  });

  const plan = (failedTries: number, random = 0, sendBy = new Date('2026-12-23T10:00:00.000Z')) => planSendRetry({ failedTries, now: eventAt, sendBy, baseMs: 1000, random });
  const delayMs = (failedTries: number, random: number) => {
    const result = plan(failedTries, random);
    return result.kind === 'retry' ? result.at.getTime() - eventAt.getTime() : undefined;
  };

  it('NTF-017: the delay doubles, with jitter between half and the whole step', () => {
    expect([1, 2, 3, 4, 5].map((tries) => delayMs(tries, 0))).toEqual([500, 1000, 2000, 4000, 8000]);
    expect(delayMs(3, 0.5)).toBe(3000);
  });

  it('NTF-017: gives up after 5 retries, or when the next try would miss the send-by', () => {
    expect(MAX_SEND_RETRIES).toBe(5);
    expect(plan(6)).toEqual({ kind: 'give_up', reason: 'provider_unavailable' });
    expect(plan(1, 0, new Date('2026-12-22T10:00:00.500Z'))).toEqual({ kind: 'give_up', reason: 'expired_unsent' });
    expect(plan(6, 0, eventAt)).toEqual({ kind: 'give_up', reason: 'expired_unsent' });
  });
});

describe('NTF-033: preferences at send time', () => {
  const check = (optOutAllowed: boolean, emailEnabled: boolean, optedOutTypes: string[]) => preferenceSuppression({ type: 'link_issued', optOutAllowed, emailEnabled, optedOutTypes });

  it('NTF-033 NTF-036: email off or an opted-out type is suppressed with its reason', () => {
    expect(check(true, true, [])).toBeUndefined();
    expect(check(true, true, ['link_issued'])).toBe('opted_out');
    expect(check(true, false, ['link_issued'])).toBe('email_disabled');
  });

  it('NTF-033: a type that cannot be opted out ignores a stored opt-out and email off', () => {
    expect(check(false, false, ['link_issued'])).toBeUndefined();
  });
});

describe('NTF-037 NTT-040: channels', () => {
  it('NTF-037 NTT-040: only email is enabled; whatsapp and voice are refused', () => {
    expect(resolveNoticeChannel('email')).toEqual({ ok: true, value: 'email' });
    for (const channel of ['whatsapp', 'voice'] as const) expect(resolveNoticeChannel(channel)).toEqual({ ok: false, error: { code: 'CHANNEL_NOT_ENABLED', channel } });
  });
});
