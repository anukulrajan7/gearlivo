import { screen } from '@testing-library/react';
import type { Row } from '@gearlivo/sdk';
import type { World } from './harness.tsx';
import { userId } from './harness.tsx';

export const actionId = '30000000-0000-4000-8000-000000000001';
export const otherActionId = '30000000-0000-4000-8000-000000000002';
export const rentalId = '40000000-0000-4000-8000-000000000001';
export const lineOne = '50000000-0000-4000-8000-000000000001';
export const lineTwo = '50000000-0000-4000-8000-000000000002';
export const unitId = '20000000-0000-4000-8000-000000000001';
export const colleagueId = '60000000-0000-4000-8000-000000000001';
export const eventId = '70000000-0000-4000-8000-000000000001';

export function actionRow(id: string, type: string, state: string, extra: Row = {}): Row {
  return {
    id,
    type,
    state,
    origin: 'user',
    rental_id: type === 'INSPECT' ? null : rentalId,
    asset_id: type === 'INSPECT' ? unitId : null,
    assignee_id: userId,
    due_at: '2026-12-17T17:00:00.000Z',
    blocked_reason: null,
    approval_reason: null,
    row_version: 3,
    created_at: '2026-12-16T09:00:00.000Z',
    updated_at: '2026-12-16T09:00:00.000Z',
    line_count: 2,
    asset_business_id: type === 'INSPECT' ? 'GL-000001' : null,
    customer_name: type === 'INSPECT' ? null : 'Acme Traders',
    ...extra,
  };
}

export interface ActionsSeed {
  open: Row[];
  detail: Row[];
  lines: Row[];
  events: Row[];
  notes: Row[];
  evidence: Row[];
  members: Row[];
  proposed: Row[];
  rentals: Row[];
  rentalLines: Row[];
  readonly calls: string[];
}

export function lineRow(id: string, status: string, businessId: string): Row {
  return { id, rental_line_id: id, rental_id: rentalId, removed_at: null, line_status: status, asset_id: `asset-${businessId}`, recipient_id: 'r1', business_id: businessId, serial: `S-${businessId}`, model_name: 'Latitude 5440', recipient_name: 'Asha' };
}

export function memberRow(id: string, userIdOf: string, name: string, role: string): Row {
  return { id, user_id: userIdOf, email: null, display_name: name, role, status: 'active', joined_at: '2026-11-01T00:00:00.000Z', removed_at: null };
}

// The fake adapter runs no SQL: each handler returns the rows the replica would hold for one query shape. The grouping, steps and routing under test are selectors and screens.
export function seedActions(world: World, initial: Partial<Omit<ActionsSeed, 'calls'>> = {}): ActionsSeed {
  const seed: ActionsSeed = {
    open: initial.open ?? [],
    detail: initial.detail ?? [],
    lines: initial.lines ?? [],
    events: initial.events ?? [],
    notes: initial.notes ?? [],
    evidence: initial.evidence ?? [],
    members: initial.members ?? [memberRow('m-owner', userId, 'Ravi Kumar', 'owner'), memberRow('m-wh', colleagueId, 'Arjun K', 'warehouse')],
    proposed: initial.proposed ?? [],
    rentals: initial.rentals ?? [],
    rentalLines: initial.rentalLines ?? [],
    calls: [],
  };
  const on = (match: RegExp, produce: (sql: string, params: readonly unknown[]) => readonly Row[]): void => {
    world.adapter.onQuery(match, (sql, params) => {
      seed.calls.push(sql);
      return produce(sql, params);
    });
  };
  on(/FROM smart_action a LEFT JOIN asset_unit au[\s\S]*a\.asset_id = \?/, (_sql, params) => seed.open.filter((row) => row['asset_id'] === params[0]));
  on(/FROM smart_action a LEFT JOIN asset_unit au/, () => seed.open);
  on(/FROM smart_action a WHERE a\.state = 'proposed'/, () => seed.proposed);
  on(/FROM smart_action a WHERE a\.id = \?/, (_sql, params) => seed.detail.filter((row) => row['id'] === params[0]));
  on(/FROM smart_action_line sl/, () => seed.lines);
  on(/FROM action_event WHERE action_id/, () => seed.events);
  on(/FROM action_note n/, () => seed.notes);
  on(/FROM evidence_item WHERE action_id/, () => seed.evidence);
  on(/FROM member/, () => seed.members);
  on(/FROM rental r LEFT JOIN customer c ON c\.id = r\.customer_id WHERE r\.id = \?/, () => seed.rentals);
  on(/FROM rental_line l/, () => seed.rentalLines);
  return seed;
}

export function lastButton(name: string): HTMLElement {
  const found = screen.getAllByRole('button', { name }).at(-1);
  if (found === undefined) throw new Error(`no button named ${name}`);
  return found;
}

export function firstButton(name: string): HTMLElement {
  const found = screen.getAllByRole('button', { name }).at(0);
  if (found === undefined) throw new Error(`no button named ${name}`);
  return found;
}
