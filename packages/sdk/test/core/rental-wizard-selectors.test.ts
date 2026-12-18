import { describe, expect, it } from 'vitest';
import { conflictsOf, priceChangeOf, proposalIdOf, selectBlockedRanges, selectCustomerOptions, selectEligibleUnits } from '../../src/core/selectors/rental-wizard.selector.ts';

const problem = (extensions: Record<string, unknown> | undefined) => ({ type: 't', title: 'x', status: 409, detail: 'd', instance: '/', code: 'RESERVATION_CONFLICT', request_id: 'r', ...(extensions === undefined ? {} : { extensions }) });

const unit = (id: string, state = 'available') => ({ id, business_id: `GL-${id}`, serial: `S-${id}`, state, condition_grade: 'A' });
const span = (assetId: string, startOn: string, endOn: string) => ({ asset_id: assetId, rental_id: `R-${assetId}`, start_on: startOn, end_on: endOn });

describe('wizard selectors (GP-S02, GP-S03, GP-039)', () => {
  it('GP-039: a unit reserved inside the dates, or in a state it cannot be rented from, is listed after the free units with its reason', () => {
    const units = [unit('1'), unit('2'), unit('3', 'maintenance'), unit('4', 'out')];
    const reservations = [span('2', '2026-12-10', '2026-12-12'), span('4', '2026-12-01', '2026-12-05')];
    const list = selectEligibleUnits(units, reservations, { startOn: '2026-12-12', endOn: '2026-12-15' });
    expect(list.map((item) => item.businessId)).toEqual(['GL-1', 'GL-4', 'GL-2', 'GL-3']);
    expect(list.find((item) => item.id === '2')?.ineligible).toEqual({ kind: 'reserved', rentalId: 'R-2', startOn: '2026-12-10', endOn: '2026-12-12' });
    expect(list.find((item) => item.id === '3')?.ineligible).toEqual({ kind: 'state', state: 'maintenance' });
  });

  it('GP-039: the overlap is closed at both ends, so a rental ending the day another starts still clashes (ADR-0001)', () => {
    const edge = selectEligibleUnits([unit('1')], [span('1', '2026-12-10', '2026-12-12')], { startOn: '2026-12-12', endOn: '2026-12-13' });
    expect(edge[0]?.ineligible?.kind).toBe('reserved');
    const after = selectEligibleUnits([unit('1')], [span('1', '2026-12-10', '2026-12-12')], { startOn: '2026-12-13', endOn: '2026-12-14' });
    expect(after[0]?.ineligible).toBeUndefined();
  });

  it('GP-S02: a day is blocked only when every bookable unit is reserved, and runs of days merge into one range', () => {
    const units = [unit('1'), unit('2'), unit('3', 'maintenance')];
    const reservations = [span('1', '2026-12-10', '2026-12-14'), span('2', '2026-12-12', '2026-12-16')];
    const ranges = selectBlockedRanges(units, reservations, '2026-12-01');
    expect(ranges).toEqual([{ start: '2026-12-12', end: '2026-12-14' }]);
  });

  it('GP-S02: a model with no bookable unit blocks the whole horizon', () => {
    const ranges = selectBlockedRanges([unit('1', 'retired')], [], '2026-12-01');
    expect(ranges).toHaveLength(1);
    expect(ranges[0]?.start).toBe('2026-12-01');
  });

  it('GP-S02: customer options keep the query order', () => {
    expect(selectCustomerOptions([{ id: 'a', legal_name: 'Acme' }, { id: 'b', legal_name: 'Zed' }])).toEqual([{ id: 'a', name: 'Acme' }, { id: 'b', name: 'Zed' }]);
  });
});

describe('typed problem extensions (GP-005, GP-041, GP-056, GP-007)', () => {
  it('GP-005: conflicts and their alternatives are read from the problem body, and a malformed entry is dropped', () => {
    const conflicts = conflictsOf(
      problem({
        conflicts: [
          { line_id: 'l1', asset_id: 'a1', business_id: 'GL-1', conflicting_rental_id: 'r9', conflicting_start_on: '2026-12-10', conflicting_end_on: '2026-12-12', alternatives: [{ asset_id: 'a2', business_id: 'GL-2' }, { nope: true }] },
          'junk',
        ],
      }),
    );
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]).toMatchObject({ lineId: 'l1', businessId: 'GL-1', conflictingRentalId: 'r9', alternatives: [{ assetId: 'a2', businessId: 'GL-2' }] });
    expect(conflictsOf(problem(undefined))).toEqual([]);
  });

  it('GP-007: the proposal id of APPROVAL_REQUIRED is read, and absent when the server named none', () => {
    expect(proposalIdOf(problem({ proposal_id: 'p1', rental_id: 'r1' }))).toBe('p1');
    expect(proposalIdOf(problem({ proposal_id: '' }))).toBeUndefined();
    expect(proposalIdOf(problem(undefined))).toBeUndefined();
  });

  it('GP-056: PRICE_CHANGED gives the new total and the delta in paise', () => {
    expect(priceChangeOf(problem({ preview: { total_paise: 400_000 }, delta_paise: 25_000 }))).toEqual({ deltaPaise: 25_000, totalPaise: 400_000 });
    expect(priceChangeOf(problem({ delta_paise: 'x' }))).toBeUndefined();
  });
});
