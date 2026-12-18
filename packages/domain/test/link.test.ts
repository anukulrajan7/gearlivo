import { describe, expect, it } from 'vitest';
import { LINK_PURPOSE_CATALOG, computeLinkExpiry, deriveLinkState, endOfDayIn, maskEmail } from '../src/index.ts';

const rule = LINK_PURPOSE_CATALOG.handover_ack;
const now = new Date('2026-12-18T10:00:00.000Z');
const hours = (n: number) => n * 3_600_000;

describe('link expiry', () => {
  it('LNT-003: 30 minutes and 31 days are refused; 1 hour and 30 days are accepted', () => {
    expect(computeLinkExpiry({ now, rule, timeZone: 'Asia/Kolkata', hours: 0.5 })).toEqual({ ok: false, error: 'expiry_too_soon' });
    expect(computeLinkExpiry({ now, rule, timeZone: 'Asia/Kolkata', hours: 31 * 24 })).toEqual({ ok: false, error: 'expiry_too_far' });
    expect(computeLinkExpiry({ now, rule, timeZone: 'Asia/Kolkata', hours: 1 })).toEqual({ ok: true, value: new Date(now.getTime() + hours(1)) });
    expect(computeLinkExpiry({ now, rule, timeZone: 'Asia/Kolkata', hours: 720 })).toEqual({ ok: true, value: new Date(now.getTime() + hours(720)) });
  });

  it('LNT-003: the default is the purpose default (72 hours for handover_ack)', () => {
    expect(computeLinkExpiry({ now, rule, timeZone: 'Asia/Kolkata' })).toEqual({ ok: true, value: new Date(now.getTime() + hours(72)) });
  });

  it('LNT-003: a day picked in Asia/Kolkata ends at 23:59:59.999 IST, which is 18:29:59.999 UTC', () => {
    expect(endOfDayIn('2026-10-28', 'Asia/Kolkata')?.toISOString()).toBe('2026-10-28T18:29:59.999Z');
    const result = computeLinkExpiry({ now, rule, timeZone: 'Asia/Kolkata', day: '2026-12-20' });
    expect(result).toEqual({ ok: true, value: new Date('2026-12-20T18:29:59.999Z') });
  });

  it('LNT-003: a day outside the bounds, an impossible day, and hours together with a day are refused', () => {
    expect(computeLinkExpiry({ now, rule, timeZone: 'Asia/Kolkata', day: '2026-12-18' })).toEqual({ ok: true, value: new Date('2026-12-18T18:29:59.999Z') });
    expect(computeLinkExpiry({ now: new Date('2026-12-18T17:45:00.000Z'), rule, timeZone: 'Asia/Kolkata', day: '2026-12-18' })).toEqual({ ok: false, error: 'expiry_too_soon' });
    expect(computeLinkExpiry({ now, rule, timeZone: 'Asia/Kolkata', day: '2027-03-01' })).toEqual({ ok: false, error: 'expiry_too_far' });
    expect(computeLinkExpiry({ now, rule, timeZone: 'Asia/Kolkata', day: '2026-02-30' })).toEqual({ ok: false, error: 'expiry_day_invalid' });
    expect(computeLinkExpiry({ now, rule, timeZone: 'Asia/Kolkata', day: '2026-12-20', hours: 5 })).toEqual({ ok: false, error: 'expiry_conflict' });
  });

  it('LNT-039: a link ending 18:29:59.999Z is active at 18:29:59Z and expired at 18:30:00Z', () => {
    const link = { revokedAt: null, useCount: 0, maxUses: 1, expiresAt: new Date('2026-10-28T18:29:59.999Z') };
    expect(deriveLinkState(link, new Date('2026-10-28T18:29:59.000Z'))).toBe('active');
    expect(deriveLinkState(link, new Date('2026-10-28T18:30:00.000Z'))).toBe('expired');
  });

  it('LNT-039: US daylight saving does not move the end of the day by an hour', () => {
    expect(endOfDayIn('2026-03-08', 'America/New_York')?.toISOString()).toBe('2026-03-09T03:59:59.999Z');
    expect(endOfDayIn('2026-03-07', 'America/New_York')?.toISOString()).toBe('2026-03-08T04:59:59.999Z');
  });
});

describe('link state', () => {
  const future = new Date('2027-01-01T00:00:00.000Z');
  const past = new Date('2026-01-01T00:00:00.000Z');
  it('LNT-013: precedence is revoked, then used, then expired, then active', () => {
    for (const revoked of [true, false]) {
      for (const used of [true, false]) {
        for (const expired of [true, false]) {
          const state = deriveLinkState({ revokedAt: revoked ? past : null, useCount: used ? 1 : 0, maxUses: 1, expiresAt: expired ? past : future }, now);
          expect(state).toBe(revoked ? 'revoked' : used ? 'used' : expired ? 'expired' : 'active');
        }
      }
    }
  });

  it('LNT-013: an unlimited-use link is never used', () => {
    expect(deriveLinkState({ revokedAt: null, useCount: 5000, maxUses: null, expiresAt: future }, now)).toBe('active');
  });
});

describe('masked contact', () => {
  it('LNK-OQ-06: shows the first letter of the local part and the last domain label', () => {
    expect(maskEmail('anukul@acme.co.in')).toBe('a•••@•••.in');
    expect(maskEmail('p@x.com')).toBe('p•••@•••.com');
  });
});
