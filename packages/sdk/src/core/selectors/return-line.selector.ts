import { num, text, textOrNull } from '../rows.ts';
import type { QueueRow, Row } from '../sync-adapter.ts';
import { accessoriesOf, payloadOf } from './handover-line.selector.ts';
import type { PendingAccessory } from './handover-line.selector.ts';
import { toRentalLine } from './rental.selector.ts';
import type { RentalLine } from './rental.selector.ts';

export type ReturnScanState = 'not-scanned' | 'queued' | 'returned';

export interface ReturnLine {
  readonly line: RentalLine;
  readonly scanState: ReturnScanState;
  readonly queuedSerial: string | undefined;
  readonly queuedMethod: string | undefined;
  readonly queuedAccessories: readonly PendingAccessory[];
  readonly scanRejected: boolean;
  readonly queuedCommandCount: number;
}

// Migration 0670 publishes no return table: a device knows the synced line (returned once the scan committed) and its own return commands still in the local queue, shown as waiting (CMD-016).
export function selectReturnLine(lineRows: readonly Row[], queue: readonly QueueRow[] | undefined, lineId: string): ReturnLine | undefined {
  const row = lineRows[0];
  if (!row) return undefined;
  const line = toRentalLine(row);
  const forLine = (queue ?? []).filter((entry) => payloadOf(entry)['rental_line_id'] === lineId && entry.type.startsWith('return.'));
  const mine = forLine.filter((entry) => entry.status === 'queued');
  const scan = [...mine].reverse().find((entry) => entry.type === 'return.scanIn');
  const scanPayload = scan ? payloadOf(scan) : {};
  const serial = scanPayload['serial'];
  const method = scanPayload['method'];
  const returned = line.returnedAt !== null || line.status === 'returned';
  return {
    line,
    scanState: returned ? 'returned' : scan ? 'queued' : 'not-scanned',
    queuedSerial: typeof serial === 'string' ? serial : undefined,
    queuedMethod: typeof method === 'string' ? method : undefined,
    queuedAccessories: mine.filter((entry) => entry.type === 'return.recordAccessories').flatMap((entry) => accessoriesOf(payloadOf(entry))),
    scanRejected: !returned && !scan && forLine.some((entry) => entry.status === 'rejected' && entry.type === 'return.scanIn'),
    queuedCommandCount: mine.length,
  };
}

function actionIdOf(entry: QueueRow): string {
  const id = payloadOf(entry)['action_id'];
  return typeof id === 'string' ? id : '';
}

export interface InspectionView {
  readonly assetId: string;
  readonly assetState: string | null;
  // The newest INSPECT action of the unit, if any.
  readonly actionId: string | undefined;
  readonly actionState: string | undefined;
  // SA-019: `action.start` needs the version the replica holds.
  readonly actionRowVersion: number | undefined;
  readonly recordQueued: boolean;
  readonly recordRejected: boolean;
  // inspection.markReady is online-only (CMD-005): it is never queued, so "available" on the replica is the only proof it happened.
  readonly available: boolean;
}

// GP-026, GP-027: the unit's synced state, its INSPECT actions, and this device's own queued inspection.record commands (the payload names the action, not the unit).
export function selectInspection(assetRows: readonly Row[], actionRows: readonly Row[], queue: readonly QueueRow[] | undefined, assetId: string): InspectionView | undefined {
  const asset = assetRows[0];
  if (!asset) return undefined;
  const actionIds = new Set(actionRows.map((row) => text(row, 'id') ?? ''));
  const records = (queue ?? []).filter((entry) => entry.type === 'inspection.record' && actionIds.has(actionIdOf(entry)));
  const newest = actionRows[actionRows.length - 1];
  const state = textOrNull(asset, 'state');
  return {
    assetId,
    assetState: state,
    actionId: newest ? text(newest, 'id') : undefined,
    actionState: newest ? text(newest, 'state') : undefined,
    actionRowVersion: newest ? num(newest, 'row_version') : undefined,
    recordQueued: records.some((entry) => entry.status === 'queued'),
    recordRejected: records.some((entry) => entry.status === 'rejected') && !records.some((entry) => entry.status === 'queued'),
    available: state === 'available',
  };
}
