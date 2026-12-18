import { err, ok } from './result.ts';
import type { Err, Ok } from './result.ts';

export const LINK_PURPOSES = [
  'handover_ack',
  'recipient_device_page',
  'issue_report',
  'extension_request',
  'vendor_assignment',
  'vendor_upload',
  'preference_opt_out',
] as const;

export type LinkPurpose = (typeof LINK_PURPOSES)[number];

export interface LinkPurposeRule {
  /** Slice 2 enables only handover_ack (S2-T3). The other purposes are registered so no migration is needed when they ship. */
  enabled: boolean;
  defaultExpiryHours: number;
  maxExpiryHours: number;
  defaultMaxUses: number | null;
  /** The highest max_uses an issuer may set. null: any positive number, or unlimited (LNK-004). */
  maxUsesCap: number | null;
  otpMin: boolean;
  operations: readonly string[];
}

const THIRTY_DAYS_HOURS = 720;

// Appendix A.2 of the secure-links spec. preference_opt_out has a 90 day default there, which is above the 30 day cap of LNK-003; it is
// issued by notifications (NTF-035), not by link.issue, so its own ceiling is kept here and is not reachable through link.issue yet.
export const LINK_PURPOSE_CATALOG: Readonly<Record<LinkPurpose, LinkPurposeRule>> = {
  handover_ack: { enabled: true, defaultExpiryHours: 72, maxExpiryHours: THIRTY_DAYS_HOURS, defaultMaxUses: 1, maxUsesCap: 1, otpMin: false, operations: ['acknowledge'] },
  recipient_device_page: {
    enabled: false,
    defaultExpiryHours: 168,
    maxExpiryHours: THIRTY_DAYS_HOURS,
    defaultMaxUses: null,
    maxUsesCap: null,
    otpMin: true,
    operations: ['view', 'report_problem', 'request_extension', 'request_return', 'acknowledge'],
  },
  issue_report: { enabled: false, defaultExpiryHours: 168, maxExpiryHours: THIRTY_DAYS_HOURS, defaultMaxUses: 1, maxUsesCap: null, otpMin: false, operations: ['submit_report', 'view_status'] },
  extension_request: { enabled: false, defaultExpiryHours: 168, maxExpiryHours: THIRTY_DAYS_HOURS, defaultMaxUses: 1, maxUsesCap: 1, otpMin: true, operations: ['request_extension'] },
  vendor_assignment: {
    enabled: false,
    defaultExpiryHours: 336,
    maxExpiryHours: THIRTY_DAYS_HOURS,
    defaultMaxUses: null,
    maxUsesCap: null,
    otpMin: true,
    operations: ['accept', 'decline', 'update_promise', 'report_done'],
  },
  vendor_upload: { enabled: false, defaultExpiryHours: 72, maxExpiryHours: THIRTY_DAYS_HOURS, defaultMaxUses: 1, maxUsesCap: 1, otpMin: false, operations: ['upload_evidence'] },
  preference_opt_out: { enabled: false, defaultExpiryHours: 2160, maxExpiryHours: 2160, defaultMaxUses: null, maxUsesCap: null, otpMin: false, operations: ['opt_out'] },
};

export function isLinkPurpose(value: string): value is LinkPurpose {
  return (LINK_PURPOSES as readonly string[]).includes(value);
}

export type LinkState = 'revoked' | 'used' | 'expired' | 'active';

export interface LinkStateInput {
  revokedAt: Date | null;
  useCount: number;
  maxUses: number | null;
  expiresAt: Date;
}

// LNK-013: derived at read time, never stored. Precedence revoked, used, expired, active. An unlimited link is never used.
export function deriveLinkState(link: LinkStateInput, now: Date): LinkState {
  if (link.revokedAt !== null) return 'revoked';
  if (link.maxUses !== null && link.useCount >= link.maxUses) return 'used';
  if (now.getTime() >= link.expiresAt.getTime()) return 'expired';
  return 'active';
}

const HOUR_MS = 3_600_000;
const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function zoneOffsetMs(timeZone: string, instantMs: number): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(instantMs));
  const get = (type: string): number => Number(parts.find((part) => part.type === type)?.value ?? '0');
  const local = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return local - Math.floor(instantMs / 1000) * 1000;
}

/** 23:59:59.999 of a calendar day in an IANA time zone, as a UTC instant (LNK-003). Returns undefined for an impossible day. */
export function endOfDayIn(day: string, timeZone: string): Date | undefined {
  const match = DAY_RE.exec(day);
  if (!match) return undefined;
  const [year, month, date] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const probe = new Date(Date.UTC(year, month - 1, date));
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== date) return undefined;
  const guess = Date.UTC(year, month - 1, date, 23, 59, 59, 999);
  const first = guess - zoneOffsetMs(timeZone, guess);
  return new Date(guess - zoneOffsetMs(timeZone, first));
}

export interface LinkExpiryInput {
  now: Date;
  rule: LinkPurposeRule;
  timeZone: string;
  hours?: number | undefined;
  day?: string | undefined;
}

export type LinkExpiryInvalid = 'expiry_conflict' | 'expiry_day_invalid' | 'expiry_too_soon' | 'expiry_too_far';

// LNK-003: at least 1 hour and at most the purpose ceiling (30 days) after issue. A picked day ends at 23:59:59.999 in the organization timezone.
export function computeLinkExpiry(input: LinkExpiryInput): Ok<Date> | Err<LinkExpiryInvalid> {
  if (input.hours !== undefined && input.day !== undefined) return err('expiry_conflict');
  let expiresAt: Date;
  if (input.day !== undefined) {
    const end = endOfDayIn(input.day, input.timeZone);
    if (!end) return err('expiry_day_invalid');
    expiresAt = end;
  } else {
    expiresAt = new Date(input.now.getTime() + (input.hours ?? input.rule.defaultExpiryHours) * HOUR_MS);
  }
  const lead = expiresAt.getTime() - input.now.getTime();
  if (lead < HOUR_MS) return err('expiry_too_soon');
  if (lead > input.rule.maxExpiryHours * HOUR_MS) return err('expiry_too_far');
  return ok(expiresAt);
}

// LNK-OQ-06 (decided 2026-12-18): the first character of the local part and the last label of the domain: a•••@•••.in
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  const local = at > 0 ? email.slice(0, at) : email;
  const domain = at > 0 ? email.slice(at + 1) : '';
  const last = domain.slice(domain.lastIndexOf('.') + 1);
  const first = Array.from(local)[0] ?? '';
  return `${first}•••@•••.${last}`;
}
