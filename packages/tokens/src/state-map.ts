import data from '../state-map.json' with { type: 'json' };

export const feedbackRoles = ['success', 'warning', 'danger', 'info', 'neutral', 'ai'] as const;
export type FeedbackRole = (typeof feedbackRoles)[number];

export interface StateEntry {
  group: string;
  value: string;
  role: FeedbackRole;
  icon: string;
  label: string;
  copyKey: string;
}

export type UnknownState = Omit<StateEntry, 'group' | 'value'>;

function toRole(role: string, where: string): FeedbackRole {
  const found = feedbackRoles.find((r) => r === role);
  if (found === undefined) throw new Error(`state-map.json: ${where} has unknown role ${role}`);
  return found;
}

export const stateMap: readonly StateEntry[] = data.entries.map((e) => ({ ...e, role: toRole(e.role, e.copyKey) }));

export const unknownState: UnknownState = { ...data.unknown, role: toRole(data.unknown.role, 'unknown') };

export function lookupState(group: string, value: string): StateEntry | UnknownState {
  return stateMap.find((e) => e.group === group && e.value === value) ?? unknownState;
}
