import { describe, expect, it } from 'vitest';
import { formatOrgDate, formatPlainDate } from '../src/format-date.ts';

const instant = new Date('2026-10-27T20:00:00Z');

describe('formatOrgDate', () => {
  it('DST-040: 2026-10-27T20:00:00Z in Asia/Kolkata shows 28 Oct 2026, whatever the device zone is', () => {
    expect(formatOrgDate(instant, 'Asia/Kolkata', 'date')).toBe('28 Oct 2026');
  });

  it('DST-040: the same instant in other org zones follows the org zone, not the device', () => {
    expect(formatOrgDate(instant, 'America/Los_Angeles', 'date')).toBe('27 Oct 2026');
    expect(formatOrgDate(instant, 'Pacific/Kiritimati', 'date')).toBe('28 Oct 2026');
    expect(formatOrgDate(instant, 'UTC', 'date')).toBe('27 Oct 2026');
  });

  it('DST-040: date-time and time styles use the org zone with a 12-hour clock', () => {
    expect(formatOrgDate(instant, 'Asia/Kolkata', 'time')).toMatch(/^1:30 am$/i);
    expect(formatOrgDate(instant, 'Asia/Kolkata', 'dateTime')).toMatch(/^28 Oct 2026, 1:30 am$/i);
  });

  it('DST-040: an ISO string input gives the same result as a Date', () => {
    expect(formatOrgDate('2026-10-27T20:00:00Z', 'Asia/Kolkata', 'date')).toBe('28 Oct 2026');
  });

  it('DST-040: an invalid instant or zone is rejected instead of showing the device zone', () => {
    expect(() => formatOrgDate('not a date', 'Asia/Kolkata', 'date')).toThrow(RangeError);
    expect(() => formatOrgDate(instant, 'Mars/Olympus', 'date')).toThrow(RangeError);
  });

  it('DST-040: the result does not change when the device zone changes (STD-TEST-32)', () => {
    const zones = ['UTC', 'Pacific/Kiritimati', 'America/Los_Angeles', 'Asia/Kolkata'];
    const results = zones.map((zone) => {
      process.env['TZ'] = zone;
      return formatOrgDate(instant, 'Asia/Kolkata', 'dateTime');
    });
    delete process.env['TZ'];
    expect(new Set(results).size).toBe(1);
  });

  it('DST-040: Hindi uses Hindi month names and Latin digits', () => {
    const text = formatOrgDate(instant, 'Asia/Kolkata', 'date', 'hi-IN');
    expect(text).toMatch(/^28 /);
    expect(text).toMatch(/2026$/);
    expect(text).not.toMatch(/[०-९]/);
  });
});

describe('formatPlainDate', () => {
  it('DST-040: a calendar date has no time and never shifts', () => {
    expect(formatPlainDate('2026-10-27')).toBe('27 Oct 2026');
    expect(formatPlainDate('2026-01-01')).toBe('1 Jan 2026');
  });

  it('DST-040: a calendar date is unchanged under every device zone (STD-TEST-32)', () => {
    const results = ['UTC', 'Pacific/Kiritimati', 'America/Los_Angeles'].map((zone) => {
      process.env['TZ'] = zone;
      return formatPlainDate('2026-10-27');
    });
    delete process.env['TZ'];
    expect(results).toEqual(['27 Oct 2026', '27 Oct 2026', '27 Oct 2026']);
  });

  it('DST-040: a value that is not YYYY-MM-DD is rejected', () => {
    expect(() => formatPlainDate('27/10/2026')).toThrow(RangeError);
    expect(() => formatPlainDate('2026-02-31')).toThrow(RangeError);
  });
});
