import { describe, expect, it } from 'vitest';
import { latePeriods, orgDateOf, returnTime } from '../src/index.ts';

describe('GP-OQ-04, RF-013: late periods, whole periods after the inclusive end date', () => {
  it('RF-013: a return on the end date, or before it, is not late (no cut-off hour)', () => {
    for (const basis of ['daily', 'weekly', 'monthly'] as const) {
      expect(latePeriods(basis, '2026-11-01', '2026-11-01')).toBe(0);
      expect(latePeriods(basis, '2026-11-01', '2026-10-20')).toBe(0);
    }
  });

  it('RFT-016: a weekly line ending 1 Nov and returned 9 Nov (8 days late) is 2 periods', () => {
    expect(latePeriods('weekly', '2026-11-01', '2026-11-09')).toBe(2);
    expect(latePeriods('weekly', '2026-11-01', '2026-11-08')).toBe(1);
    expect(latePeriods('weekly', '2026-11-01', '2026-11-02')).toBe(1);
  });

  it('GP-OQ-04: a daily line counts each day after the end date', () => {
    expect(latePeriods('daily', '2026-12-30', '2027-01-02')).toBe(3);
  });

  it('RF-013: a monthly line is late by the months that cover the return date, clamped at month ends', () => {
    expect(latePeriods('monthly', '2026-01-31', '2026-02-28')).toBe(1);
    expect(latePeriods('monthly', '2026-01-31', '2026-03-01')).toBe(2);
    expect(latePeriods('monthly', '2026-11-01', '2026-12-01')).toBe(1);
    expect(latePeriods('monthly', '2026-11-01', '2026-12-02')).toBe(2);
  });

  it('RF-013: an invalid date is never late', () => {
    expect(latePeriods('daily', 'nope', '2026-11-01')).toBe(0);
  });

  it('GP-081: the org date of a return near midnight follows the org timezone, whatever the host timezone', () => {
    expect(orgDateOf(new Date('2026-12-31T18:00:00Z'), 'Asia/Kolkata')).toBe('2026-12-31');
    expect(orgDateOf(new Date('2026-12-31T19:00:00Z'), 'Asia/Kolkata')).toBe('2027-01-01');
    expect(latePeriods('daily', '2026-12-31', orgDateOf(new Date('2026-12-31T19:00:00Z'), 'Asia/Kolkata'))).toBe(1);
    expect(latePeriods('daily', '2026-12-31', orgDateOf(new Date('2026-12-31T18:00:00Z'), 'Asia/Kolkata'))).toBe(0);
    expect(orgDateOf(new Date('2026-12-31T09:59:00Z'), 'Pacific/Kiritimati')).toBe('2026-12-31');
    expect(orgDateOf(new Date('2026-12-31T10:00:00Z'), 'Pacific/Kiritimati')).toBe('2027-01-01');
  });
});

describe('GP-081, GP-OQ-25: the return time is capped at the commit time', () => {
  const commit = new Date('2027-01-01T01:00:00Z');

  it('GPT-102: a device time before the commit time is kept', () => {
    expect(returnTime(new Date('2026-12-31T18:05:00Z'), commit)).toEqual(new Date('2026-12-31T18:05:00Z'));
  });

  it('GPT-102: a device time after the commit time, a missing one and an unreadable one all give the commit time', () => {
    expect(returnTime(new Date('2027-01-01T04:00:00Z'), commit)).toEqual(commit);
    expect(returnTime(undefined, commit)).toEqual(commit);
    expect(returnTime(new Date('not a date'), commit)).toEqual(commit);
  });
});
