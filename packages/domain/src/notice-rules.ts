// Pure notification rules (docs/specs/notifications). Times, working days and random numbers are passed in: nothing here reads a clock.
import { assertNever } from './never.ts';
import { addDays, isIsoDate } from './org-date.ts';
import { err, ok } from './result.ts';
import type { Result } from './result.ts';

const MS_PER_MINUTE = 60_000;
const MS_PER_HOUR = 3_600_000;

// NTF-024: a higher rank wins whatever order the events arrive in. bounced outranks failed only so that two terminal events still give one answer.
const DELIVERY_RANK = { queued: 0, sent: 1, delivered: 2, suppressed: 3, failed: 4, bounced: 5 } as const;
export type DeliveryStatus = keyof typeof DELIVERY_RANK;
export const deliveryStatuses = Object.keys(DELIVERY_RANK) as readonly DeliveryStatus[];

export function nextDeliveryStatus(current: DeliveryStatus, incoming: DeliveryStatus): DeliveryStatus {
  return DELIVERY_RANK[incoming] > DELIVERY_RANK[current] ? incoming : current;
}

export function deliveryStatusOf(events: readonly DeliveryStatus[]): DeliveryStatus {
  return events.reduce(nextDeliveryStatus, 'queued');
}

export type NoticeChannel = 'email' | 'whatsapp' | 'voice';

export interface ChannelNotEnabled {
  readonly code: 'CHANNEL_NOT_ENABLED';
  readonly channel: NoticeChannel;
}

// NTF-037: whatsapp and voice need consent and DLT registration first, and no setting turns them on.
export function resolveNoticeChannel(channel: NoticeChannel): Result<'email', ChannelNotEnabled> {
  return channel === 'email' ? ok(channel) : err({ code: 'CHANNEL_NOT_ENABLED', channel });
}

export interface LocaleChoice<Locale extends string> {
  readonly preferred: string | undefined;
  readonly orgDefault: string | undefined;
  readonly enabled: readonly Locale[];
}

// NTF-011
export function resolveNoticeLocale<Locale extends string>({ preferred, orgDefault, enabled }: LocaleChoice<Locale>): Locale | 'en-IN' {
  for (const wanted of [preferred, orgDefault]) {
    const match = enabled.find((locale) => locale === wanted);
    if (match !== undefined) return match;
  }
  return 'en-IN';
}

export interface PreferenceCheck {
  readonly type: string;
  readonly optOutAllowed: boolean;
  readonly emailEnabled: boolean;
  readonly optedOutTypes: readonly string[];
}

// NTF-033: a type that cannot be opted out is sent even if an older row still lists it or email is off.
export function preferenceSuppression({ type, optOutAllowed, emailEnabled, optedOutTypes }: PreferenceCheck): 'email_disabled' | 'opted_out' | undefined {
  if (!optOutAllowed) return undefined;
  if (!emailEnabled) return 'email_disabled';
  return optedOutTypes.includes(type) ? 'opted_out' : undefined;
}

export type Weekday = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

const WEEKDAY_BY_UTC_DAY: readonly Weekday[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export function weekdayOf(date: string): Weekday {
  return WEEKDAY_BY_UTC_DAY[new Date(`${date}T00:00:00Z`).getUTCDay()] ?? 'sun';
}

// Callers guarantee a valid date and at least one working day, or this would never stop.
function shiftWorkingDays(date: string, count: number, step: 1 | -1, workingDays: ReadonlySet<Weekday>): string {
  let day = date;
  for (let left = count; left > 0; ) {
    day = addDays(day, step);
    if (workingDays.has(weekdayOf(day))) left -= 1;
  }
  return day;
}

function zoneOffsetMs(instantMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(instantMs));
  const pick = (type: string): number => Number(parts.find((part) => part.type === type)?.value);
  return Date.UTC(pick('year'), pick('month') - 1, pick('day'), pick('hour'), pick('minute'), pick('second')) - instantMs;
}

/** The instant at which the org's wall clock reads `hour`:00 on `date`. */
export function orgInstantAt(date: string, hour: number, timeZone: string): Date {
  const wall = Date.parse(`${date}T00:00:00Z`) + hour * MS_PER_HOUR;
  // The offset is read twice: a clock change can fall between the first guess and the real instant.
  const guess = wall - zoneOffsetMs(wall, timeZone);
  const second = wall - zoneOffsetMs(guess, timeZone);
  // When the clocks jump over `hour`, neither reading matches it; the later one is on `date`, the earlier one can be the day before.
  return new Date(zoneOffsetMs(second, timeZone) === wall - second ? second : Math.max(guess, second));
}

export const RETURN_REMINDER_HOUR = 9;
export const MAX_RETURN_OVERDUE_NOTICES = 3;
export const RETURN_OVERDUE_EVERY_WORKING_DAYS = 2;

export interface ReturnReminderOccurrence {
  readonly type: 'return_due_soon' | 'return_overdue';
  readonly sequence: number;
  readonly on: string;
  readonly at: Date;
}

export interface ReturnReminderInput {
  readonly endOn: string;
  /** The org calendar (WSP-022). An org with no working days gets no reminders: the caller decides what an empty calendar means. */
  readonly workingDays: ReadonlySet<Weekday>;
  readonly timeZone: string;
}

// NTF-005, without holidays. Whether a line is still out is the caller's question.
export function returnReminderOccurrences({ endOn, workingDays, timeZone }: ReturnReminderInput): readonly ReturnReminderOccurrence[] {
  if (workingDays.size === 0 || !isIsoDate(endOn)) return [];
  const occurrence = (type: ReturnReminderOccurrence['type'], sequence: number, on: string): ReturnReminderOccurrence => ({
    type,
    sequence,
    on,
    at: orgInstantAt(on, RETURN_REMINDER_HOUR, timeZone),
  });
  const occurrences = [occurrence('return_due_soon', 1, shiftWorkingDays(endOn, 1, -1, workingDays))];
  let on = shiftWorkingDays(endOn, 1, 1, workingDays);
  for (let sequence = 1; sequence <= MAX_RETURN_OVERDUE_NOTICES; sequence += 1) {
    occurrences.push(occurrence('return_overdue', sequence, on));
    on = shiftWorkingDays(on, RETURN_OVERDUE_EVERY_WORKING_DAYS, 1, workingDays);
  }
  return occurrences;
}

export type SendByRule =
  | { readonly kind: 'after'; readonly minutes: number }
  | { readonly kind: 'end_of_due_day' }
  | { readonly kind: 'until_link_expiry' }
  | { readonly kind: 'until_maintenance_start' };

export interface SendByFacts {
  /** When the event happened, or when the scheduled occurrence fell due. */
  readonly eventAt: Date;
  readonly dueOn?: string;
  readonly timeZone?: string;
  readonly linkExpiresAt?: Date;
  readonly maintenanceStartsAt?: Date;
}

/** Undefined means the fact the rule needs was not passed. */
export function sendByOf(rule: SendByRule, facts: SendByFacts): Date | undefined {
  switch (rule.kind) {
    case 'after':
      return new Date(facts.eventAt.getTime() + rule.minutes * MS_PER_MINUTE);
    case 'end_of_due_day':
      return facts.dueOn === undefined || facts.timeZone === undefined ? undefined : orgInstantAt(addDays(facts.dueOn, 1), 0, facts.timeZone);
    case 'until_link_expiry':
      return facts.linkExpiresAt;
    case 'until_maintenance_start':
      return facts.maintenanceStartsAt;
    default:
      return assertNever(rule);
  }
}

export function isPastSendBy(now: Date, sendBy: Date): boolean {
  return now.getTime() >= sendBy.getTime();
}

export const MAX_SEND_RETRIES = 5;

export interface SendRetryInput {
  /** Tries that have failed so far, the first send included. */
  readonly failedTries: number;
  readonly now: Date;
  readonly sendBy: Date;
  readonly baseMs: number;
  /** In [0, 1), for jitter. */
  readonly random: number;
}

export type SendRetryPlan = { readonly kind: 'retry'; readonly at: Date } | { readonly kind: 'give_up'; readonly reason: 'provider_unavailable' | 'expired_unsent' };

// NTF-017: the step doubles per failed try; jitter picks a point in its upper half so retries do not arrive together.
export function planSendRetry({ failedTries, now, sendBy, baseMs, random }: SendRetryInput): SendRetryPlan {
  if (isPastSendBy(now, sendBy)) return { kind: 'give_up', reason: 'expired_unsent' };
  if (failedTries > MAX_SEND_RETRIES) return { kind: 'give_up', reason: 'provider_unavailable' };
  const step = baseMs * 2 ** (failedTries - 1);
  const at = new Date(now.getTime() + (step / 2) * (1 + random));
  return isPastSendBy(at, sendBy) ? { kind: 'give_up', reason: 'expired_unsent' } : { kind: 'retry', at };
}
