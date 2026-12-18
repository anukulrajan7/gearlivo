import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { DepositPendingAdjustments } from '@gearlivo/contracts';
import { canDo } from '../core/can.ts';
import { createSlice2Commands } from '../core/commands/slice2-commands.ts';
import type { Slice2Commands } from '../core/commands/slice2-commands.ts';
import { actionEventsQuery, actionEvidenceQuery, actionLinesQuery, actionNotesQuery, actionQuery, assignedActionsQuery, evidenceForLineQuery, proposedActionsQuery } from '../core/queries/actions.sql.ts';
import { orgBasicsQuery } from '../core/queries/team.sql.ts';
import { dueLinesQuery, rentalDetailQuery, rentalLineQuery, rentalLinesQuery, rentalListQuery } from '../core/queries/rentals.sql.ts';
import type { RentalListFilters } from '../core/queries/rentals.sql.ts';
import type { ContractDownload, ReadResult } from '../core/read/read-api.ts';
import { selectActionDetail, selectActionList } from '../core/selectors/action.selector.ts';
import type { ActionDetail, ActionItem } from '../core/selectors/action.selector.ts';
import { selectHandoverLine } from '../core/selectors/handover-line.selector.ts';
import type { HandoverLine } from '../core/selectors/handover-line.selector.ts';
import { selectProposals } from '../core/selectors/proposal.selector.ts';
import type { ProposalItem } from '../core/selectors/proposal.selector.ts';
import { orgToday, selectDueList, selectRentalDetail, selectRentalList } from '../core/selectors/rental.selector.ts';
import type { DueList, RentalDetail, RentalListItem } from '../core/selectors/rental.selector.ts';
import { text } from '../core/rows.ts';
import { useQuery, useSession } from './hooks.ts';
import { useSdk } from './provider.ts';

export interface Loaded<T> {
  readonly data: T;
  readonly loading: boolean;
}

// STD-SDK-06: the screens call these wrappers; payloads are parsed against the contract schema before anything is sent or enqueued.
export function useSlice2Commands(): Slice2Commands {
  const { commands } = useSdk();
  return useMemo(() => createSlice2Commands(commands), [commands]);
}

export interface Slice2Abilities {
  readonly createRental: boolean;
  readonly reserve: boolean;
  readonly cancelRental: boolean;
  readonly approveCancellation: boolean;
  readonly scanOut: boolean;
  readonly removeScan: boolean;
  readonly recordDeposit: boolean;
  readonly releaseDeposit: boolean;
  readonly proposeDepositAdjustment: boolean;
  readonly approveDepositAdjustment: boolean;
  readonly rejectDepositAdjustment: boolean;
  readonly readContract: boolean;
}

// STD-SDK-07: the same can() as the server, for hiding a button. A scoped cell (approve, reject) is read as "possible"; the server re-checks the scope (WSP-055).
export function useSlice2Abilities(): Slice2Abilities {
  const { role } = useSession();
  return useMemo(
    () => ({
      createRental: canDo(role, 'rental.createDraft'),
      reserve: canDo(role, 'rental.reserve'),
      cancelRental: canDo(role, 'rental.cancel'),
      approveCancellation: canDo(role, 'rental.cancel.approve', { satisfied: ['not_proposer_or_solo'] }),
      scanOut: canDo(role, 'handover.scanOut'),
      removeScan: canDo(role, 'handover.removeScan'),
      recordDeposit: canDo(role, 'deposit.record'),
      releaseDeposit: canDo(role, 'deposit.release'),
      proposeDepositAdjustment: canDo(role, 'deposit.adjust.propose'),
      approveDepositAdjustment: canDo(role, 'deposit.adjust.approve', { satisfied: ['not_proposer_or_solo'] }),
      rejectDepositAdjustment: canDo(role, 'deposit.adjust.reject', { satisfied: ['own_proposal'] }),
      readContract: canDo(role, 'contract.read'),
    }),
    [role],
  );
}

export function useRentals(filter: RentalListFilters = {}): Loaded<readonly RentalListItem[]> {
  const query = useMemo(() => rentalListQuery(filter), [filter.status, filter.customerId]);
  return useQuery(query, selectRentalList);
}

export function useRental(rentalId: string): Loaded<RentalDetail | undefined> {
  const detail = useQuery(useMemo(() => rentalDetailQuery(rentalId), [rentalId]));
  const lines = useQuery(useMemo(() => rentalLinesQuery(rentalId), [rentalId]));
  const data = useMemo(() => selectRentalDetail(detail.data, lines.data), [detail.data, lines.data]);
  return { data, loading: detail.loading || lines.loading };
}

// GP-051: computed at read time from the synced lines and the org calendar (org_basics.timezone). No server route is involved, so it works offline and for the warehouse.
export function useRentalDue(): Loaded<DueList> {
  const { now } = useSdk();
  const lines = useQuery(dueLinesQuery());
  const org = useQuery(orgBasicsQuery());
  const timeZone = text(org.data[0] ?? {}, 'timezone');
  const data = useMemo(() => selectDueList(lines.data, orgToday(now(), timeZone)), [lines.data, timeZone, now]);
  return { data, loading: lines.loading || org.loading };
}

export function useAssignedActions(kind: string): Loaded<readonly ActionItem[]> {
  const { userId } = useSession();
  const query = useMemo(() => assignedActionsQuery(kind, userId ?? ''), [kind, userId]);
  return useQuery(query, selectActionList);
}

export function useAction(actionId: string): Loaded<ActionDetail | undefined> {
  const action = useQuery(useMemo(() => actionQuery(actionId), [actionId]));
  const lines = useQuery(useMemo(() => actionLinesQuery(actionId), [actionId]));
  const events = useQuery(useMemo(() => actionEventsQuery(actionId), [actionId]));
  const notes = useQuery(useMemo(() => actionNotesQuery(actionId), [actionId]));
  const evidence = useQuery(useMemo(() => actionEvidenceQuery(actionId), [actionId]));
  const data = useMemo(() => selectActionDetail(action.data, lines.data, events.data, notes.data, evidence.data), [action.data, lines.data, events.data, notes.data, evidence.data]);
  return { data, loading: action.loading || lines.loading || events.loading || notes.loading || evidence.loading };
}

export function useHandoverLine(lineId: string): Loaded<HandoverLine | undefined> {
  const { adapter } = useSdk();
  const queue = useSyncExternalStore(adapter.queue.rows.subscribe, adapter.queue.rows.getSnapshot, adapter.queue.rows.getSnapshot);
  const line = useQuery(useMemo(() => rentalLineQuery(lineId), [lineId]));
  const evidence = useQuery(useMemo(() => evidenceForLineQuery(lineId), [lineId]));
  const data = useMemo(() => selectHandoverLine(line.data, evidence.data, queue, lineId), [line.data, evidence.data, queue, lineId]);
  return { data, loading: line.loading || evidence.loading || queue === undefined };
}

export interface ServerRead<T> {
  readonly result: ReadResult<T> | undefined;
  readonly loading: boolean;
  readonly refresh: () => void;
}

// A read with no replica rows. It loads on mount and again when the connection returns or `refresh()` is called; an offline load reads `offline` (STD-WEB-09).
function useServerRead<T>(key: string, load: () => Promise<ReadResult<T>>): ServerRead<T> {
  const { adapter } = useSdk();
  const connected = useSyncExternalStore(adapter.status().subscribe, () => adapter.status().getSnapshot().connected, () => adapter.status().getSnapshot().connected);
  const [tick, setTick] = useState(0);
  const [state, setState] = useState<{ readonly key: string; readonly result: ReadResult<T> } | undefined>(undefined);
  useEffect(() => {
    let live = true;
    void load().then((result) => {
      if (live) setState({ key, result });
    });
    return () => {
      live = false;
    };
  }, [key, connected, tick]);
  const refresh = useCallback(() => {
    setTick((value) => value + 1);
  }, []);
  const current = state?.key === key ? state.result : undefined;
  return { result: current, loading: current === undefined, refresh };
}

export function usePendingDeposits(): ServerRead<DepositPendingAdjustments> {
  const { reads } = useSdk();
  return useServerRead('deposits.pending', () => reads.pendingDepositAdjustments());
}

// GP-035: a short-lived signed URL. It is read again on every mount and never cached, because it expires (contractUrlSeconds).
export function useContractUrl(rentalId: string): ServerRead<ContractDownload> {
  const { reads } = useSdk();
  return useServerRead(`contract.${rentalId}`, () => reads.contractDownload(rentalId));
}

export interface Proposals {
  readonly items: readonly ProposalItem[];
  readonly loading: boolean;
  readonly deposits: ServerRead<DepositPendingAdjustments>['result'];
  readonly refresh: () => void;
}

// GP-077, GP-079: Home's "Needs your approval". Deposit adjustments are an online read; proposed actions come from the replica.
export function useProposals(): Proposals {
  const deposits = usePendingDeposits();
  const actions = useQuery(proposedActionsQuery(), selectActionList);
  const adjustments = deposits.result?.kind === 'ok' ? deposits.result.data : undefined;
  const items = useMemo(() => selectProposals(adjustments, actions.data), [adjustments, actions.data]);
  return { items, loading: deposits.loading || actions.loading, deposits: deposits.result, refresh: deposits.refresh };
}
