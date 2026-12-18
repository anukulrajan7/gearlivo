import type { QueueRow, Row } from '../sync-adapter.ts';
import { toActionEvidence } from './action.selector.ts';
import type { ActionEvidence } from './action.selector.ts';
import { toRentalLine } from './rental.selector.ts';
import type { RentalLine } from './rental.selector.ts';

export type HandoverScanState = 'not-scanned' | 'queued' | 'handed-over';

export interface PendingAccessory {
  readonly name: string;
  readonly answer: string;
}

export interface HandoverLine {
  readonly line: RentalLine;
  readonly scanState: HandoverScanState;
  readonly queuedSerial: string | undefined;
  readonly queuedMethod: string | undefined;
  readonly queuedAccessories: readonly PendingAccessory[];
  readonly acknowledgementQueued: boolean;
  // The server refused a scan this device queued (the queue row is `rejected`); the screen tells the user to scan again (CMD-014).
  readonly scanRejected: boolean;
  // Stored evidence of this line, for example the signature of a drawn acknowledgement (GP-016).
  readonly evidence: readonly ActionEvidence[];
  readonly queuedCommandCount: number;
}

export function payloadOf(row: QueueRow): Record<string, unknown> {
  return typeof row.payload === 'object' && row.payload !== null ? (row.payload as Record<string, unknown>) : {};
}

export function accessoriesOf(payload: Record<string, unknown>): readonly PendingAccessory[] {
  const items = payload['items'];
  if (!Array.isArray(items)) return [];
  return items.flatMap((entry: unknown): PendingAccessory[] => {
    if (typeof entry !== 'object' || entry === null) return [];
    const { name, answer } = entry as Record<string, unknown>;
    return typeof name === 'string' && typeof answer === 'string' ? [{ name, answer }] : [];
  });
}

// Migration 0670 publishes no handover table and no read route exists, so what the device can know is: the synced line (dispatched once the scan and acknowledgement committed),
// the stored evidence of the line, and its own offline-capable commands still in the local queue (CMD-016: shown as waiting, never as confirmed).
export function selectHandoverLine(lineRows: readonly Row[], evidenceRows: readonly Row[], queue: readonly QueueRow[] | undefined, lineId: string): HandoverLine | undefined {
  const row = lineRows[0];
  if (!row) return undefined;
  const line = toRentalLine(row);
  const mine = (queue ?? []).filter((entry) => entry.status === 'queued' && payloadOf(entry)['rental_line_id'] === lineId && entry.type.startsWith('handover.'));
  const rejectedScan = (queue ?? []).some((entry) => entry.status === 'rejected' && payloadOf(entry)['rental_line_id'] === lineId && entry.type === 'handover.scanOut');
  const scan = [...mine].reverse().find((entry) => entry.type === 'handover.scanOut');
  const scanPayload = scan ? payloadOf(scan) : {};
  const serial = scanPayload['serial'];
  const method = scanPayload['method'];
  const accessories = mine.filter((entry) => entry.type === 'handover.recordAccessories').flatMap((entry) => accessoriesOf(payloadOf(entry)));
  const handedOver = line.dispatchedAt !== null || line.status === 'out' || line.status === 'returned';
  return {
    line,
    scanState: handedOver ? 'handed-over' : scan ? 'queued' : 'not-scanned',
    queuedSerial: typeof serial === 'string' ? serial : undefined,
    queuedMethod: typeof method === 'string' ? method : undefined,
    queuedAccessories: accessories,
    acknowledgementQueued: mine.some((entry) => entry.type === 'handover.acknowledgeOnDevice'),
    scanRejected: rejectedScan && !scan && !handedOver,
    evidence: evidenceRows.map(toActionEvidence),
    queuedCommandCount: mine.length,
  };
}
