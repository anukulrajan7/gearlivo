import { ACTION_TYPES, ROLES, canExecuteType, dueBucket, orgDateOf } from '@gearlivo/domain';
import type { ActionType } from '@gearlivo/domain';
import { memoizeLast } from '../memoize.ts';
import { textOrNull } from '../rows.ts';
import type { Row } from '../sync-adapter.ts';
import { toActionItem } from './action.selector.ts';
import type { ActionDetail, ActionItem, ActionProgress } from './action.selector.ts';
import type { TeamMember } from './team.selector.ts';

export interface ActionRow extends ActionItem {
  readonly assetBusinessId: string | null;
  readonly customerName: string | null;
}

export function toActionRow(row: Row): ActionRow {
  return { ...toActionItem(row), assetBusinessId: textOrNull(row, 'asset_business_id'), customerName: textOrNull(row, 'customer_name') };
}

export const selectActionRows: (rows: readonly Row[]) => readonly ActionRow[] = memoizeLast((rows: readonly Row[]) => rows.map(toActionRow));

export type ActionGroupBy = 'due' | 'type';
export type DueGroupKey = 'overdue' | 'today' | 'later' | 'unscheduled';

export interface ActionGroup {
  readonly by: ActionGroupBy;
  readonly key: string;
  readonly rows: readonly ActionRow[];
}

const dueOrder: readonly DueGroupKey[] = ['overdue', 'today', 'later', 'unscheduled'];

// SA-038, SA-067: grouped by due bucket (org timezone) or by type word; each group keeps the due order of the query. An empty group is not returned.
export function groupActions(rows: readonly ActionRow[], by: ActionGroupBy, nowMs: number, timeZone: string): readonly ActionGroup[] {
  const key = (row: ActionRow): string => {
    if (by === 'type') return row.type;
    if (row.dueAt === null) return 'unscheduled';
    const due = new Date(row.dueAt);
    return Number.isNaN(due.getTime()) ? 'unscheduled' : dueBucket(due, new Date(nowMs), (instant) => orgDateOf(instant, timeZone));
  };
  const order: readonly string[] = by === 'type' ? ACTION_TYPES : dueOrder;
  const buckets = new Map<string, ActionRow[]>();
  for (const row of rows) {
    const bucket = buckets.get(key(row));
    if (bucket === undefined) buckets.set(key(row), [row]);
    else bucket.push(row);
  }
  const known = order.filter((name) => buckets.has(name));
  const rest = [...buckets.keys()].filter((name) => !order.includes(name));
  return [...known, ...rest].map((name) => ({ by, key: name, rows: buckets.get(name) ?? [] }));
}

// Whole days past due, never below 1 once the time has passed; undefined when it is not overdue.
export function overdueDays(dueAt: string | null, nowMs: number): number | undefined {
  if (dueAt === null) return undefined;
  const due = Date.parse(dueAt);
  if (Number.isNaN(due) || due >= nowMs) return undefined;
  return Math.max(1, Math.floor((nowMs - due) / 86_400_000));
}

export type ActionStepStatus = 'done' | 'current' | 'blocked' | 'todo';

export interface ActionStepView {
  readonly id: string;
  readonly labelKey: string;
  readonly status: ActionStepStatus;
  readonly evidence?: { readonly count: number; readonly required: number } | undefined;
}

interface StepDef {
  readonly id: string;
  readonly labelKey: string;
}

// Appendix C: the fixed steps of each enabled type. The first step is the one the owning command finishes line by line (SA-013).
const stepDefs: Readonly<Record<string, readonly StepDef[]>> = {
  DELIVER: [
    { id: 'scanOut', labelKey: 'sa.step.scanOut' },
    { id: 'accessories', labelKey: 'sa.step.accessoriesOut' },
    { id: 'acknowledge', labelKey: 'sa.step.acknowledge' },
  ],
  COLLECT: [
    { id: 'scanIn', labelKey: 'sa.step.scanIn' },
    { id: 'accessories', labelKey: 'sa.step.accessoriesBack' },
  ],
  RETURN: [
    { id: 'scanIn', labelKey: 'sa.step.scanIn' },
    { id: 'accessories', labelKey: 'sa.step.accessoriesBack' },
  ],
  INSPECT: [{ id: 'inspect', labelKey: 'sa.step.inspect' }],
};

export const evidenceStepOf: Readonly<Record<string, 'handover' | 'return' | 'inspection'>> = { DELIVER: 'handover', COLLECT: 'return', RETURN: 'return', INSPECT: 'inspection' };

// SA-056: one current step. Only `stored` photos are counted (EVD-016). A DELIVER asks one stored photo per line (SA-013); the other types ask none in v1.
export function selectActionSteps(detail: ActionDetail, progress: ActionProgress): readonly ActionStepView[] {
  const defs = stepDefs[detail.type] ?? [];
  const running = detail.state === 'executing' || detail.state === 'blocked';
  const finished = detail.state === 'completed' || detail.state === 'verified';
  const evidenceStep = evidenceStepOf[detail.type];
  const stored = detail.evidence.filter((item) => item.status === 'stored' && item.step === evidenceStep).length;
  const required = detail.type === 'DELIVER' ? detail.lines.filter((line) => !line.removed).length : 0;
  let currentTaken = false;
  return defs.map((def, index) => {
    const done = finished || (running && index === 0 && progress.complete);
    let status: ActionStepStatus = 'todo';
    if (done) status = 'done';
    else if (running && !currentTaken) {
      currentTaken = true;
      status = detail.state === 'blocked' ? 'blocked' : 'current';
    }
    const withEvidence = index === 0 && required > 0;
    return { id: def.id, labelKey: def.labelKey, status, ...(withEvidence ? { evidence: { count: stored, required } } : {}) };
  });
}

export type CompletionKind = 'handover' | 'return' | 'inspection';

export interface CompletionTarget {
  readonly kind: CompletionKind;
  readonly href: string;
}

// SA-072: a DELIVER, COLLECT, RETURN or INSPECT is finished by the command of the screen it opens, never by a generic Complete.
export function completionTarget(type: string, actionId: string, assetId: string | null): CompletionTarget | undefined {
  if (type === 'DELIVER') return { kind: 'handover', href: `/actions/${actionId}/handover` };
  if (type === 'COLLECT' || type === 'RETURN') return { kind: 'return', href: `/actions/${actionId}/return` };
  if (type === 'INSPECT' && assetId !== null) return { kind: 'inspection', href: `/assets/${assetId}/inspection` };
  return undefined;
}

export interface AssignableMember {
  readonly userId: string;
  readonly name: string;
  readonly openCount: number;
}

// SA-034: active members whose role can run the type, each with their count of open actions.
export function selectAssignableMembers(members: readonly TeamMember[], type: string, open: readonly ActionRow[]): readonly AssignableMember[] {
  const actionType = ACTION_TYPES.find((name): name is ActionType => name === type);
  if (actionType === undefined) return [];
  return members
    .filter((member) => member.status === 'active' && roleCanRun(member.role, actionType))
    .map((member) => ({ userId: member.userId, name: member.displayName, openCount: open.filter((row) => row.assigneeId === member.userId).length }));
}

function roleCanRun(role: string, type: ActionType): boolean {
  const known = ROLES.find((name) => name === role);
  return known !== undefined && canExecuteType(known, type);
}
