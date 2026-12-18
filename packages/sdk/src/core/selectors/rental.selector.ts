import { RENTAL_STATUSES, daysBetween, orgDateOf } from '@gearlivo/domain';
import type { RentalStatus } from '@gearlivo/domain';
import { memoizeLast } from '../memoize.ts';
import { num, text, textOrNull } from '../rows.ts';
import type { Row } from '../sync-adapter.ts';

export const dueSoonDays = 7;

export type LineDueState = 'not-out' | 'returned' | 'overdue' | 'due-today' | 'due-soon' | 'later';

export interface RentalListItem {
  readonly id: string;
  readonly status: string;
  readonly statusLabelKey: string;
  readonly rateBasis: string | null;
  readonly startOn: string;
  readonly endOn: string;
  readonly customerId: string | null;
  readonly customerName: string | null;
  readonly lineCount: number;
  readonly rowVersion: number;
}

export interface RentalLine {
  readonly id: string;
  readonly rentalId: string;
  readonly assetId: string;
  readonly recipientId: string;
  readonly recipientName: string | null;
  readonly status: string;
  readonly startOn: string;
  readonly endOn: string;
  readonly dispatchedAt: string | null;
  readonly returnedAt: string | null;
  readonly businessId: string | null;
  readonly serial: string | null;
  readonly modelName: string | null;
  readonly assetState: string | null;
  readonly reservationId: string | null;
  readonly reservationStatus: string | null;
  // Null on a warehouse device: the stream carries no money column (GP-051, CUR-029).
  readonly ratePaise: number | null;
  readonly expectedDepositPaise: number | null;
}

export interface RentalDetail extends RentalListItem {
  readonly lines: readonly RentalLine[];
}

export interface DueLine extends RentalLine {
  readonly customerName: string | null;
  readonly dueState: LineDueState;
  // Negative when overdue.
  readonly daysLeft: number;
}

export interface DueList {
  readonly overdue: readonly DueLine[];
  readonly dueSoon: readonly DueLine[];
}

function isRentalStatus(value: string): value is RentalStatus {
  return (RENTAL_STATUSES as readonly string[]).includes(value);
}

// The catalogue entries belong to the rental screens (S2-T16); an unknown status gets one neutral key instead of a throw.
export function rentalStatusLabelKey(status: string): string {
  return isRentalStatus(status) ? `gp.rental.status.${status}` : 'gp.rental.status.unknown';
}

export function lineDueState(line: { readonly status: string; readonly endOn: string; readonly returnedAt: string | null }, today: string): LineDueState {
  if (line.returnedAt !== null || line.status === 'returned') return 'returned';
  if (line.status !== 'out') return 'not-out';
  const left = daysBetween(today, line.endOn);
  if (Number.isNaN(left)) return 'later';
  if (left < 0) return 'overdue';
  if (left === 0) return 'due-today';
  return left <= dueSoonDays ? 'due-soon' : 'later';
}

export function toRentalListItem(row: Row): RentalListItem {
  const status = text(row, 'status') ?? '';
  return {
    id: text(row, 'id') ?? '',
    status,
    statusLabelKey: rentalStatusLabelKey(status),
    rateBasis: textOrNull(row, 'rate_basis'),
    startOn: text(row, 'start_on') ?? '',
    endOn: text(row, 'end_on') ?? '',
    customerId: textOrNull(row, 'customer_id'),
    customerName: textOrNull(row, 'customer_name'),
    lineCount: num(row, 'line_count') ?? 0,
    rowVersion: num(row, 'row_version') ?? 0,
  };
}

export function toRentalLine(row: Row): RentalLine {
  return {
    id: text(row, 'id') ?? '',
    rentalId: text(row, 'rental_id') ?? '',
    assetId: text(row, 'asset_id') ?? '',
    recipientId: text(row, 'recipient_id') ?? '',
    recipientName: textOrNull(row, 'recipient_name'),
    status: text(row, 'status') ?? '',
    startOn: text(row, 'start_on') ?? '',
    endOn: text(row, 'end_on') ?? '',
    dispatchedAt: textOrNull(row, 'dispatched_at'),
    returnedAt: textOrNull(row, 'returned_at'),
    businessId: textOrNull(row, 'business_id'),
    serial: textOrNull(row, 'serial'),
    modelName: textOrNull(row, 'model_name'),
    assetState: textOrNull(row, 'asset_state'),
    reservationId: textOrNull(row, 'reservation_id'),
    reservationStatus: textOrNull(row, 'reservation_status'),
    ratePaise: num(row, 'rate_paise') ?? null,
    expectedDepositPaise: num(row, 'expected_deposit_paise') ?? null,
  };
}

export const selectRentalList: (rows: readonly Row[]) => readonly RentalListItem[] = memoizeLast((rows: readonly Row[]) => rows.map(toRentalListItem));

export const selectRentalLines: (rows: readonly Row[]) => readonly RentalLine[] = memoizeLast((rows: readonly Row[]) => rows.map(toRentalLine));

export function selectRentalDetail(rental: readonly Row[], lines: readonly Row[]): RentalDetail | undefined {
  const row = rental[0];
  return row ? { ...toRentalListItem(row), lines: lines.map(toRentalLine) } : undefined;
}

export function orgToday(nowMs: number, timeZone: string | undefined): string {
  return orgDateOf(new Date(nowMs), timeZone ?? 'Asia/Kolkata');
}

// GP-020, GP-051: lines out and due within 7 days, plus overdue lines (end date before today in the org timezone). Nothing is stored and nothing can be dismissed.
export function selectDueList(rows: readonly Row[], today: string): DueList {
  const overdue: DueLine[] = [];
  const dueSoon: DueLine[] = [];
  for (const row of rows) {
    const line = toRentalLine(row);
    const dueState = lineDueState(line, today);
    if (dueState === 'later' || dueState === 'returned' || dueState === 'not-out') continue;
    const item: DueLine = { ...line, customerName: textOrNull(row, 'customer_name'), dueState, daysLeft: daysBetween(today, line.endOn) };
    (dueState === 'overdue' ? overdue : dueSoon).push(item);
  }
  return { overdue, dueSoon };
}
