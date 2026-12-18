import { approvalPoints, workingHoursSchema } from '@gearlivo/contracts';
import type { weekdays } from '@gearlivo/contracts';
import { canDo } from '../can.ts';
import type { Role } from '../can.ts';
import { memoizeLast } from '../memoize.ts';
import { num, text, textOrNull } from '../rows.ts';
import type { Row } from '../sync-adapter.ts';
import { parseJson } from './json.ts';

export type Weekday = (typeof weekdays)[number];
export type ApprovalPointId = (typeof approvalPoints)[number];

export interface DayHours {
  readonly open: string;
  readonly close: string;
}

export interface OrgSettings {
  readonly name: string;
  readonly currency: string;
  readonly timezone: string;
  // A weekday with no entry is closed (WSP-020).
  readonly workingHours: Readonly<Partial<Record<Weekday, DayHours>>>;
}

export interface ApprovalPoint {
  readonly enabled: boolean;
  readonly thresholdPaise: number | null;
}

export interface ApprovalPolicy {
  readonly version: number;
  readonly points: Readonly<Record<ApprovalPointId, ApprovalPoint>>;
  readonly changedBy: string | null;
  readonly changedAt: string | null;
  // WSP-054: no approval history is synced in slice 1 (no approve command exists yet), so the count is 0 until that stream lands.
  readonly selfApprovedThisMonth: number;
}

export type SettingsAccess = 'manage' | 'none';

// WSP-S09 and WSP-S10: the matrix names one key for both screens' write, and nobody else reads them.
export function selectSettingsAccess(role: Role | undefined): SettingsAccess {
  return canDo(role, 'org.settings.manage') ? 'manage' : 'none';
}

export function selectApprovalAccess(role: Role | undefined): SettingsAccess {
  return canDo(role, 'approvalPolicy.manage') ? 'manage' : 'none';
}

function hoursOf(value: unknown): OrgSettings['workingHours'] {
  const parsed = workingHoursSchema.safeParse(parseJson(value));
  return parsed.success ? parsed.data : {};
}

export const selectOrgSettings: (rows: readonly Row[]) => OrgSettings | undefined = memoizeLast((rows: readonly Row[]) => {
  const row = rows[0];
  if (row === undefined) return undefined;
  return {
    name: text(row, 'name') ?? '',
    currency: text(row, 'currency') ?? 'INR',
    timezone: text(row, 'timezone') ?? '',
    workingHours: hoursOf(row['working_hours']),
  };
});

// WSP-064: `undefined` until the organization row has synced, so a gate waits instead of guessing.
export function selectOperationsCanSetRates(rows: readonly Row[]): boolean | undefined {
  const row = rows[0];
  return row === undefined ? undefined : num(row, 'operations_can_set_rates') === 1;
}

function pointOf(raw: unknown, id: ApprovalPointId): ApprovalPoint {
  const entry = raw !== null && typeof raw === 'object' ? (raw as Record<string, unknown>)[id] : undefined;
  const record = entry !== null && typeof entry === 'object' ? (entry as Record<string, unknown>) : {};
  const threshold = record['thresholdPaise'];
  return { enabled: id === 'depositAdjustment' || record['enabled'] === true, thresholdPaise: typeof threshold === 'number' ? threshold : null };
}

export const selectApprovalPolicy: (rows: readonly Row[]) => ApprovalPolicy | undefined = memoizeLast((rows: readonly Row[]) => {
  const row = rows[0];
  if (row === undefined) return undefined;
  const raw = parseJson(row['points']);
  return {
    version: num(row, 'version') ?? 0,
    points: Object.fromEntries(approvalPoints.map((id) => [id, pointOf(raw, id)])) as Record<ApprovalPointId, ApprovalPoint>,
    changedBy: textOrNull(row, 'created_by_name'),
    changedAt: textOrNull(row, 'created_at'),
    selfApprovedThisMonth: 0,
  };
});
