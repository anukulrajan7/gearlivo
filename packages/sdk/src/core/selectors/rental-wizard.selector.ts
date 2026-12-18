import { addDays } from '@gearlivo/domain';
import type { Problem } from '@gearlivo/contracts';
import { memoizeLast } from '../memoize.ts';
import { text, textOrNull } from '../rows.ts';
import type { Row } from '../sync-adapter.ts';

export interface PickOption {
  readonly id: string;
  readonly name: string;
}

export const selectCustomerOptions: (rows: readonly Row[]) => readonly PickOption[] = memoizeLast((rows: readonly Row[]) => rows.map((row) => ({ id: text(row, 'id') ?? '', name: text(row, 'legal_name') ?? '' })));

export const selectRecipientOptions: (rows: readonly Row[]) => readonly PickOption[] = memoizeLast((rows: readonly Row[]) => rows.map((row) => ({ id: text(row, 'id') ?? '', name: text(row, 'display_name') ?? '' })));

// The states a unit can be promised from (the server's own list, GP-039). Anything else is shown with its state as the reason.
const bookableStates: readonly string[] = ['available', 'out'];

export interface EligibleUnit {
  readonly id: string;
  readonly businessId: string;
  readonly serial: string | null;
  readonly grade: string | null;
  readonly ineligible: { readonly kind: 'state'; readonly state: string } | { readonly kind: 'reserved'; readonly rentalId: string; readonly startOn: string; readonly endOn: string } | undefined;
}

export interface DateRange {
  readonly startOn: string;
  readonly endOn: string;
}

interface ReservationSpan {
  readonly assetId: string;
  readonly rentalId: string;
  readonly startOn: string;
  readonly endOn: string;
}

function spansOf(rows: readonly Row[]): readonly ReservationSpan[] {
  return rows.map((row) => ({ assetId: text(row, 'asset_id') ?? '', rentalId: text(row, 'rental_id') ?? '', startOn: text(row, 'start_on') ?? '', endOn: text(row, 'end_on') ?? '' }));
}

// GP-039, GP-S03: the same closed-interval overlap as the exclusion constraint (ADR-0001), so what the picker offers is what the server accepts, unless someone else wins the race (GP-005).
export function selectEligibleUnits(units: readonly Row[], reservations: readonly Row[], range: DateRange | undefined): readonly EligibleUnit[] {
  const spans = spansOf(reservations);
  const items = units.map((row): EligibleUnit => {
    const id = text(row, 'id') ?? '';
    const state = text(row, 'state') ?? '';
    const clash = range === undefined ? undefined : spans.find((span) => span.assetId === id && span.startOn <= range.endOn && range.startOn <= span.endOn);
    const ineligible: EligibleUnit['ineligible'] = !bookableStates.includes(state)
      ? { kind: 'state', state }
      : clash === undefined
        ? undefined
        : { kind: 'reserved', rentalId: clash.rentalId, startOn: clash.startOn, endOn: clash.endOn };
    return { id, businessId: text(row, 'business_id') ?? '', serial: textOrNull(row, 'serial'), grade: textOrNull(row, 'condition_grade'), ineligible };
  });
  return [...items.filter((item) => item.ineligible === undefined), ...items.filter((item) => item.ineligible !== undefined)];
}

export interface BlockedRange {
  readonly start: string;
  readonly end: string;
}

const horizonDays = 366;

// GP-S02: a day is blocked on the calendar when no unit of the model is free that day. Runs of blocked days are merged into ranges.
export function selectBlockedRanges(units: readonly Row[], reservations: readonly Row[], fromDay: string): readonly BlockedRange[] {
  const bookable = units.filter((row) => bookableStates.includes(text(row, 'state') ?? '')).map((row) => text(row, 'id') ?? '');
  const spans = spansOf(reservations).filter((span) => bookable.includes(span.assetId));
  const ranges: BlockedRange[] = [];
  let open: { start: string; end: string } | undefined;
  for (let offset = 0; offset < horizonDays; offset += 1) {
    const day = addDays(fromDay, offset);
    const taken = new Set(spans.filter((span) => span.startOn <= day && day <= span.endOn).map((span) => span.assetId));
    const full = bookable.length === 0 || taken.size >= bookable.length;
    if (full) open = open === undefined ? { start: day, end: day } : { start: open.start, end: day };
    else if (open !== undefined) {
      ranges.push(open);
      open = undefined;
    }
  }
  if (open !== undefined) ranges.push(open);
  return ranges;
}

export interface ConflictAlternative {
  readonly assetId: string;
  readonly businessId: string;
}

export interface ReservationConflictItem {
  readonly lineId: string;
  readonly assetId: string;
  readonly businessId: string;
  readonly conflictingRentalId: string;
  readonly conflictingStartOn: string;
  readonly conflictingEndOn: string;
  readonly alternatives: readonly ConflictAlternative[];
}

function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

// GP-005, GP-041: the typed body of RESERVATION_CONFLICT. A malformed entry is dropped, never thrown on.
export function conflictsOf(problem: Problem): readonly ReservationConflictItem[] {
  const list = record(problem.extensions)?.['conflicts'];
  if (!Array.isArray(list)) return [];
  return list.flatMap((entry: unknown): ReservationConflictItem[] => {
    const item = record(entry);
    if (item === undefined) return [];
    const alternatives = Array.isArray(item['alternatives'])
      ? item['alternatives'].flatMap((alt: unknown): ConflictAlternative[] => {
          const one = record(alt);
          return one === undefined || str(one['asset_id']) === '' ? [] : [{ assetId: str(one['asset_id']), businessId: str(one['business_id']) }];
        })
      : [];
    return [
      {
        lineId: str(item['line_id']),
        assetId: str(item['asset_id']),
        businessId: str(item['business_id']),
        conflictingRentalId: str(item['conflicting_rental_id']),
        conflictingStartOn: str(item['conflicting_start_on']),
        conflictingEndOn: str(item['conflicting_end_on']),
        alternatives,
      },
    ];
  });
}

// GP-007, WSP-023: APPROVAL_REQUIRED names the proposal the cancellation waits on.
export function proposalIdOf(problem: Problem): string | undefined {
  const id = record(problem.extensions)?.['proposal_id'];
  return typeof id === 'string' && id !== '' ? id : undefined;
}

// GP-056, RF-019: PRICE_CHANGED carries the new preview and the change in paise.
export function priceChangeOf(problem: Problem): { readonly deltaPaise: number; readonly totalPaise: number } | undefined {
  const extensions = record(problem.extensions);
  const preview = record(extensions?.['preview']);
  const delta = extensions?.['delta_paise'];
  const total = preview?.['total_paise'];
  return typeof delta === 'number' && typeof total === 'number' ? { deltaPaise: delta, totalPaise: total } : undefined;
}
