import { useMemo } from 'react';
import { openActionsQuery, targetActionsQuery } from '../core/queries/actions.sql.ts';
import { memberListQuery } from '../core/queries/team.sql.ts';
import { selectActionRows, selectAssignableMembers } from '../core/selectors/action-screens.selector.ts';
import type { ActionRow, AssignableMember } from '../core/selectors/action-screens.selector.ts';
import { selectTeam } from '../core/selectors/team.selector.ts';
import { useQuery } from './hooks.ts';
import type { Loaded } from './slice2-hooks.ts';
import { useSdk } from './provider.ts';

// --- actions (S2-T17) ---
export function useOpenActions(): Loaded<readonly ActionRow[]> {
  return useQuery(openActionsQuery(), selectActionRows);
}

export function useTargetActions(target: { readonly assetId?: string | undefined; readonly rentalId?: string | undefined }): Loaded<readonly ActionRow[]> {
  const query = useMemo(() => targetActionsQuery(target), [target.assetId, target.rentalId]);
  return useQuery(query, selectActionRows);
}

// SA-034: who can run this type, with their open count. Warehouse and technician devices hold no member stream, so the list is empty there.
export function useAssignableMembers(type: string): Loaded<readonly AssignableMember[]> {
  const members = useQuery(useMemo(() => memberListQuery({ status: 'active' }), []), selectTeam);
  const open = useOpenActions();
  const data = useMemo(() => selectAssignableMembers(members.data, type, open.data), [members.data, type, open.data]);
  return { data, loading: members.loading || open.loading };
}
