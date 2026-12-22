import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { DepositPendingAdjustments, PricePolicyList, PricingPreview, RentalCancellation, RentalDeposit } from '@gearlivo/contracts';
import { canDo } from '../core/can.ts';
import { createSlice2Commands } from '../core/commands/slice2-commands.ts';
import type { Slice2Commands } from '../core/commands/slice2-commands.ts';
import { actionEventsQuery, actionEvidenceQuery, actionLinesQuery, actionNotesQuery, actionQuery, assignedActionsQuery, evidenceForLineQuery, proposedActionsQuery } from '../core/queries/actions.sql.ts';
import { ratesSettingQuery } from '../core/queries/settings.sql.ts';
import { orgBasicsQuery } from '../core/queries/team.sql.ts';
import { assetStateQuery, customerPickQuery, dueLinesQuery, inspectionActionsQuery, modelReservationsQuery, modelUnitsQuery, recipientPickQuery, rentalDetailQuery, rentalLineQuery, rentalLinesQuery, rentalListQuery } from '../core/queries/rentals.sql.ts';
import type { RentalListFilters } from '../core/queries/rentals.sql.ts';
import type { ContractDownload, PreviewOutcome, ReadResult } from '../core/read/read-api.ts';
import { selectActionDetail, selectActionList } from '../core/selectors/action.selector.ts';
import type { ActionDetail, ActionItem } from '../core/selectors/action.selector.ts';
import { selectInspection, selectReturnLine } from '../core/selectors/return-line.selector.ts';
import type { InspectionView, ReturnLine } from '../core/selectors/return-line.selector.ts';
import { selectHandoverLine } from '../core/selectors/handover-line.selector.ts';
import type { HandoverLine } from '../core/selectors/handover-line.selector.ts';
import { selectOperationsCanSetRates } from '../core/selectors/settings.selector.ts';
import { selectProposals } from '../core/selectors/proposal.selector.ts';
import type { ProposalItem } from '../core/selectors/proposal.selector.ts';
import { orgToday, selectDueList, selectRentalDetail, selectRentalList } from '../core/selectors/rental.selector.ts';
import { selectBlockedRanges, selectCustomerOptions, selectEligibleUnits, selectRecipientOptions } from '../core/selectors/rental-wizard.selector.ts';
import type { BlockedRange, DateRange, EligibleUnit, PickOption } from '../core/selectors/rental-wizard.selector.ts';
import type { DueList, RentalDetail, RentalListItem } from '../core/selectors/rental.selector.ts';
import { contactEventsQuery, contactVersionsQuery, customerAddressesQuery, customerCountQuery, customerDevicesQuery, customerDetailQuery, customerDuplicatesQuery, customerListQuery, customerRecipientsQuery, recipientDetailQuery, recipientDevicesQuery } from '../core/queries/customers.sql.ts';
import type { CustomerListFilters } from '../core/queries/customers.sql.ts';
import { selectContactHistory, selectCustomerDetail, selectCustomerList, selectRecipientDetail, selectRecipientDevices, selectRecipients } from '../core/selectors/customer.selector.ts';
import type { ContactHistory, CustomerDetail, CustomerListItem, RecipientDetail, RecipientDevice, RecipientItem } from '../core/selectors/customer.selector.ts';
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
  // "Possible": the role could do this for some scope. The server re-checks the scope (WSP-055).
  readonly approveCancellationPossible: boolean;
  readonly scanOut: boolean;
  readonly removeScan: boolean;
  readonly recordDeposit: boolean;
  readonly releaseDeposit: boolean;
  readonly proposeDepositAdjustment: boolean;
  readonly approveDepositAdjustmentPossible: boolean;
  readonly rejectDepositAdjustmentPossible: boolean;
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
      approveCancellationPossible: canDo(role, 'rental.cancel.approve', { satisfied: ['not_proposer_or_solo'] }),
      scanOut: canDo(role, 'handover.scanOut'),
      removeScan: canDo(role, 'handover.removeScan'),
      recordDeposit: canDo(role, 'deposit.record'),
      releaseDeposit: canDo(role, 'deposit.release'),
      proposeDepositAdjustment: canDo(role, 'deposit.adjust.propose'),
      approveDepositAdjustmentPossible: canDo(role, 'deposit.adjust.approve', { satisfied: ['not_proposer_or_solo'] }),
      rejectDepositAdjustmentPossible: canDo(role, 'deposit.adjust.reject', { satisfied: ['own_proposal'] }),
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

// GP-051: computed at read time from the synced lines and the org calendar (org_basics.timezone), with the same lineDueState as GET /v1/rentals/due. It works offline and for the warehouse.
// Until org_basics has synced the calendar is unknown, so it reports loading and an empty list instead of guessing a timezone.
export function useRentalDue(): Loaded<DueList> {
  const { now } = useSdk();
  const lines = useQuery(dueLinesQuery());
  const org = useQuery(orgBasicsQuery());
  const timeZone = text(org.data[0] ?? {}, 'timezone');
  const data = useMemo(() => (timeZone === undefined ? { overdue: [], dueSoon: [] } : selectDueList(lines.data, orgToday(now(), timeZone))), [lines.data, timeZone, now]);
  return { data, loading: lines.loading || org.loading || timeZone === undefined };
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

export function useReturnLine(lineId: string): Loaded<ReturnLine | undefined> {
  const { adapter } = useSdk();
  const queue = useSyncExternalStore(adapter.queue.rows.subscribe, adapter.queue.rows.getSnapshot, adapter.queue.rows.getSnapshot);
  const line = useQuery(useMemo(() => rentalLineQuery(lineId), [lineId]));
  const data = useMemo(() => selectReturnLine(line.data, queue, lineId), [line.data, queue, lineId]);
  return { data, loading: line.loading || queue === undefined };
}

export function useInspection(assetId: string): Loaded<InspectionView | undefined> {
  const { adapter } = useSdk();
  const queue = useSyncExternalStore(adapter.queue.rows.subscribe, adapter.queue.rows.getSnapshot, adapter.queue.rows.getSnapshot);
  const asset = useQuery(useMemo(() => assetStateQuery(assetId), [assetId]));
  const actions = useQuery(useMemo(() => inspectionActionsQuery(assetId), [assetId]));
  const data = useMemo(() => selectInspection(asset.data, actions.data, queue, assetId), [asset.data, actions.data, queue, assetId]);
  return { data, loading: asset.loading || actions.loading || queue === undefined };
}

export interface ServerRead<T> {
  readonly result: ReadResult<T> | undefined;
  readonly loading: boolean;
  readonly refresh: () => void;
  // When the loaded value stops being good (a signed URL), as epoch milliseconds. It auto-refreshes `refreshLeadMs` before this.
  readonly expiresAt: number | undefined;
}

const refreshLeadMs = 30_000;

// A read with no replica rows. It loads on mount and again when the connection returns or `refresh()` is called; an offline load reads `offline` (STD-WEB-09).
// A rejected load is `unavailable`, never an unhandled rejection. With `expiry`, it reloads itself `refreshLeadMs` before the value expires while the hook is mounted.
export function useServerRead<T>(key: string, load: () => Promise<ReadResult<T>>, expiry?: (data: T) => number | undefined, enabled = true): ServerRead<T> {
  const { adapter, now } = useSdk();
  const connected = useSyncExternalStore(adapter.status().subscribe, () => adapter.status().getSnapshot().connected, () => adapter.status().getSnapshot().connected);
  const [tick, setTick] = useState(0);
  const [state, setState] = useState<{ readonly key: string; readonly result: ReadResult<T> } | undefined>(undefined);
  useEffect(() => {
    if (!enabled) return undefined;
    let live = true;
    load().then(
      (result) => {
        if (live) setState({ key, result });
      },
      () => {
        if (live) setState({ key, result: { kind: 'unavailable' } });
      },
    );
    return () => {
      live = false;
    };
  }, [key, connected, tick, enabled]);
  const refresh = useCallback(() => {
    setTick((value) => value + 1);
  }, []);
  const current = state?.key === key ? state.result : undefined;
  const expiresAt = current?.kind === 'ok' && expiry ? expiry(current.data) : undefined;
  useEffect(() => {
    if (expiresAt === undefined) return undefined;
    const timer = setTimeout(refresh, Math.max(0, expiresAt - refreshLeadMs - now()));
    return () => {
      clearTimeout(timer);
    };
  }, [expiresAt, refresh, now]);
  return { result: current, loading: enabled && current === undefined, refresh, expiresAt };
}

export function usePendingDeposits(): ServerRead<DepositPendingAdjustments> {
  const { reads } = useSdk();
  return useServerRead('deposits.pending', () => reads.pendingDepositAdjustments());
}

// GP-035: a short-lived signed URL (contractUrlSeconds). It is read again on every mount, never cached, and reloaded ~30s before `expiresAt` while mounted.
export function useContractUrl(rentalId: string): ServerRead<ContractDownload> {
  const { reads } = useSdk();
  return useServerRead(`contract.${rentalId}`, () => reads.contractDownload(rentalId), (download) => {
    const at = Date.parse(download.expires_at);
    return Number.isNaN(at) ? undefined : at;
  });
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

// --- rates (S2-T16) ---
// RF-043, RF-063: the policy list is an online read; offline it reads `offline` and the screen says so (RF-S01).
export function usePricePolicies(): ServerRead<PricePolicyList> {
  const { reads } = useSdk();
  return useServerRead('pricing.policies', () => reads.pricePolicies());
}

export interface RatesAccess {
  readonly allowed: boolean;
  readonly loading: boolean;
  readonly operationsCanSetRates: boolean;
}

// RF-063, RF-065, WSP-064: the same can() as the server, fed with the organization setting from the replica. An operations user waits (`loading`) until the organization row has synced.
export function useRatesAccess(): RatesAccess {
  const { role } = useSession();
  const setting = useQuery(ratesSettingQuery(), selectOperationsCanSetRates);
  const on = setting.data === true;
  const allowed = canDo(role, 'pricePolicy.manage', { orgSettings: { operationsCanSetRates: on } });
  return { allowed, loading: setting.data === undefined && !canDo(role, 'pricePolicy.manage'), operationsCanSetRates: on };
}

// GP-040, RF-007: the preview runs again whenever the inputs change, and not at all while they are incomplete (`undefined`).
export function usePricingPreview(input: PricingPreview | undefined): ServerRead<PreviewOutcome> {
  const { reads } = useSdk();
  return useServerRead(`pricing.preview.${JSON.stringify(input ?? null)}`, () => (input === undefined ? Promise.resolve({ kind: 'unavailable' } as const) : reads.pricingPreview(input)), undefined, input !== undefined);
}

// --- rentals (S2-T16) ---
// GP-S11, RF-043: the deposit balance is the ledger's number, read online each time the panel opens or a deposit command lands.
export function useRentalDeposit(rentalId: string): ServerRead<RentalDeposit> {
  const { reads } = useSdk();
  return useServerRead(`deposit.${rentalId}`, () => reads.rentalDeposit(rentalId));
}

// GP-007: the replica holds no cancellation proposals, so a reload asks the server whether one is still waiting for approval.
export function useRentalCancellation(rentalId: string): ServerRead<RentalCancellation> {
  const { reads } = useSdk();
  return useServerRead(`cancellation.${rentalId}`, () => reads.rentalCancellation(rentalId));
}

export function useCustomerOptions(): Loaded<readonly PickOption[]> {
  return useQuery(customerPickQuery(), selectCustomerOptions);
}

export function useRecipientOptions(customerId: string | undefined): Loaded<readonly PickOption[]> {
  const query = useMemo(() => recipientPickQuery(customerId ?? ''), [customerId]);
  const result = useQuery(query, selectRecipientOptions);
  return customerId === undefined ? { data: [], loading: false } : result;
}

export interface EligibleUnits {
  readonly units: readonly EligibleUnit[];
  readonly blocked: readonly BlockedRange[];
  readonly loading: boolean;
}

// GP-S03, GP-039: units of one model free for the dates, from the replica. The server re-checks on reserve (GP-005).
export function useEligibleUnits(modelId: string | undefined, range: DateRange | undefined): EligibleUnits {
  const { now } = useSdk();
  const units = useQuery(useMemo(() => modelUnitsQuery(modelId ?? ''), [modelId]));
  const reservations = useQuery(useMemo(() => modelReservationsQuery(modelId ?? ''), [modelId]));
  const org = useQuery(orgBasicsQuery());
  const timeZone = text(org.data[0] ?? {}, 'timezone');
  const today = orgToday(now(), timeZone);
  const startOn = range?.startOn;
  const endOn = range?.endOn;
  const eligible = useMemo(() => (modelId === undefined ? [] : selectEligibleUnits(units.data, reservations.data, startOn === undefined || endOn === undefined ? undefined : { startOn, endOn })), [modelId, units.data, reservations.data, startOn, endOn]);
  const blocked = useMemo(() => (modelId === undefined ? [] : selectBlockedRanges(units.data, reservations.data, today)), [modelId, units.data, reservations.data, today]);
  return { units: eligible, blocked, loading: units.loading || reservations.loading };
}

// --- customers (S2-T15) ---
export interface CustomerAbilities {
  readonly readCustomers: boolean;
  readonly manageCustomer: boolean;
  readonly manageRecipient: boolean;
  readonly changeContact: boolean;
}

// STD-SDK-07: the same can() as the server (CUR-033). The server re-checks every command.
export function useCustomerAbilities(): CustomerAbilities {
  const { role } = useSession();
  return useMemo(
    () => ({
      readCustomers: canDo(role, 'customer.read'),
      manageCustomer: canDo(role, 'customer.manage'),
      manageRecipient: canDo(role, 'recipient.manage'),
      changeContact: canDo(role, 'contact.change'),
    }),
    [role],
  );
}

export interface CustomerPage {
  readonly items: readonly CustomerListItem[];
  readonly total: number;
  readonly loading: boolean;
}

// CUR-036: search, filters and paging are SQL on the replica; the screen keeps them in the URL.
export function useCustomers(filter: CustomerListFilters = {}): CustomerPage {
  const { search, hasDevices, unverified, limit, offset } = filter;
  const list = useQuery(useMemo(() => customerListQuery({ search, hasDevices, unverified, limit, offset }), [search, hasDevices, unverified, limit, offset]), selectCustomerList);
  const count = useQuery(useMemo(() => customerCountQuery({ search, hasDevices, unverified }), [search, hasDevices, unverified]));
  const total = typeof count.data[0]?.['total'] === 'number' ? count.data[0]['total'] : 0;
  return { items: list.data, total, loading: list.loading || count.loading };
}

export function useCustomer(customerId: string): Loaded<CustomerDetail | undefined> {
  const detail = useQuery(useMemo(() => customerDetailQuery(customerId), [customerId]));
  const addresses = useQuery(useMemo(() => customerAddressesQuery(customerId), [customerId]));
  const data = useMemo(() => selectCustomerDetail(detail.data, addresses.data), [detail.data, addresses.data]);
  return { data, loading: detail.loading || addresses.loading };
}

// CUR-003: matches on the normalized name or the GSTIN, from the synced customers. A warning only.
export function useDuplicateCustomers(nameKey: string, gstin: string | undefined, excludeId?: string): Loaded<readonly { readonly id: string; readonly name: string }[]> {
  const rows = useQuery(useMemo(() => customerDuplicatesQuery(nameKey, gstin, excludeId), [nameKey, gstin, excludeId]));
  const data = useMemo(() => rows.data.map((row) => ({ id: text(row, 'id') ?? '', name: text(row, 'legal_name') ?? '' })), [rows.data]);
  return { data, loading: rows.loading };
}

export function useCustomerRecipients(customerId: string): Loaded<readonly RecipientItem[]> {
  return useQuery(useMemo(() => customerRecipientsQuery(customerId), [customerId]), selectRecipients);
}

// CUR-029: on a warehouse device every column but the display name, delivery address and status reads null; the selector tolerates that.
export function useRecipient(recipientId: string): Loaded<RecipientDetail | undefined> {
  return useQuery(useMemo(() => recipientDetailQuery(recipientId), [recipientId]), selectRecipientDetail);
}

export function useRecipientDevices(recipientId: string): Loaded<readonly RecipientDevice[]> {
  return useQuery(useMemo(() => recipientDevicesQuery(recipientId), [recipientId]), selectRecipientDevices);
}

// CUR-023: every version of one customer or recipient contact, newest first, with the status derived from its events.
export function useContactHistory(ownerKind: 'customer' | 'recipient', ownerId: string): Loaded<ContactHistory> {
  const { now } = useSdk();
  const versions = useQuery(useMemo(() => contactVersionsQuery(ownerKind, ownerId), [ownerKind, ownerId]));
  const events = useQuery(useMemo(() => contactEventsQuery(ownerKind, ownerId), [ownerKind, ownerId]));
  const data = useMemo(() => selectContactHistory(versions.data, events.data, new Date(now())), [versions.data, events.data, now]);
  return { data, loading: versions.loading || events.loading };
}

export function useCustomerDevices(customerId: string): Loaded<readonly RecipientDevice[]> {
  return useQuery(useMemo(() => customerDevicesQuery(customerId), [customerId]), selectRecipientDevices);
}
