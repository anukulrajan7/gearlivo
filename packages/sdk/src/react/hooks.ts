import { useCallback, useMemo, useState, useSyncExternalStore } from 'react';
import { canDo } from '../core/can.ts';
import type { CanContext, PermissionKey } from '../core/can.ts';
import type { SessionSnapshot } from '../core/auth/session.ts';
import type { CommandState } from '../core/commands/status.ts';
import type { SubmitOptions, SubmitOutcome } from '../core/commands/client.ts';
import { memoizeLast } from '../core/memoize.ts';
import type { Query } from '../core/queries/probe.sql.ts';
import type { Row } from '../core/sync-adapter.ts';
import { selectMobilePill, selectWebIndicator } from '../core/selectors/sync-indicator.selector.ts';
import type { IndicatorInput, MobilePill, WebIndicator } from '../core/selectors/sync-indicator.selector.ts';
import { selectBanner } from '../core/selectors/banner.selector.ts';
import type { Banner } from '../core/selectors/banner.selector.ts';
import { selectMoreBadge } from '../core/selectors/more-badge.selector.ts';
import type { MoreBadge } from '../core/selectors/more-badge.selector.ts';
import { heldRows } from '../core/commands/queue.ts';
import { useSdk } from './provider.ts';

const noRows: readonly Row[] = [];

// Reads the local replica through SyncAdapter.watch. `undefined` rows means "not loaded yet", shown as `loading`.
export function useQuery<T = readonly Row[]>(query: Query, select?: (rows: readonly Row[]) => T): { readonly data: T; readonly loading: boolean } {
  const { adapter } = useSdk();
  const key = `${query.sql}\u0000${JSON.stringify(query.params)}`;
  const watch = useMemo(() => adapter.watch(query.sql, query.params), [adapter, key]);
  const rows = useSyncExternalStore(watch.subscribe, watch.getSnapshot, watch.getSnapshot);
  const data = useMemo(() => (select ? select(rows ?? noRows) : ((rows ?? noRows) as T)), [rows, select]);
  return { data, loading: rows === undefined };
}

export interface CommandHandle {
  submit(payload: unknown, options?: SubmitOptions): Promise<SubmitOutcome>;
  readonly canSubmit: ReturnType<ReturnType<typeof useSdk>['commands']['canSubmit']>;
  readonly state: CommandState | undefined;
}

// STD-SDK-06: the hook reads the status from the book (hydrated from the local queue), not from a promise.
export function useCommand(type: string): CommandHandle {
  const { commands, statusBook, adapter } = useSdk();
  const [commandId, setCommandId] = useState<string | undefined>(undefined);
  const book = useSyncExternalStore(statusBook.subscribe, statusBook.getSnapshot, statusBook.getSnapshot);
  const status = useSyncExternalStore(adapter.status().subscribe, adapter.status().getSnapshot, adapter.status().getSnapshot);
  const submit = useCallback(
    async (payload: unknown, options?: SubmitOptions) => {
      const outcome = await commands.submit(type, payload, options);
      if ('commandId' in outcome) setCommandId(outcome.commandId);
      return outcome;
    },
    [commands, type],
  );
  // `status.connected` is read so the hook re-renders when connectivity changes and canSubmit is recomputed.
  const canSubmit = useMemo(() => commands.canSubmit(type), [commands, type, status.connected]);
  return { submit, canSubmit, state: commandId === undefined ? undefined : book.get(commandId) };
}

export function useSession(): SessionSnapshot {
  const { session } = useSdk();
  return useSyncExternalStore(session.store.subscribe, session.store.getSnapshot, session.store.getSnapshot);
}

// STD-SDK-07: the same can() as the server. The UI never checks a role name.
export function useCan(permission: PermissionKey, context?: CanContext): boolean {
  return canDo(useSession().role, permission, context);
}

export interface SyncSummary {
  readonly input: IndicatorInput;
  readonly web: WebIndicator;
  readonly pill: MobilePill;
  readonly badge: MoreBadge | undefined;
  readonly banner: Banner | undefined;
  readonly updateRequired: boolean;
}

const summarize = memoizeLast(
  (connected: boolean, syncing: boolean, uploading: boolean, rows: Parameters<typeof heldRows>[0] | undefined, session: SessionSnapshot, updateRequired: boolean): SyncSummary => {
    const queue = rows ?? [];
    const scope = session.userId === undefined ? undefined : { userId: session.userId, orgId: session.orgId };
    const held = scope ? heldRows(queue, scope).length : 0;
    const rejected = queue.filter((r) => r.status === 'rejected').length;
    const input: IndicatorInput = { connected, syncing, uploading, queued: queue.length - rejected - held, rejected, held, authState: session.state };
    return {
      input,
      web: selectWebIndicator(input),
      pill: selectMobilePill(input),
      badge: selectMoreBadge(queue.length),
      banner: selectBanner({ updateRequired, reauth: session.state === 'reauth-required', offline: !connected, held }),
      updateRequired,
    };
  },
);

// One snapshot for the sync indicator, the mobile pill, the More badge and the banner.
export function useSyncStatus(): SyncSummary {
  const { adapter, session, uploader, flags } = useSdk();
  const status = useSyncExternalStore(adapter.status().subscribe, adapter.status().getSnapshot, adapter.status().getSnapshot);
  const rows = useSyncExternalStore(adapter.queue.rows.subscribe, adapter.queue.rows.getSnapshot, adapter.queue.rows.getSnapshot);
  const sessionSnapshot = useSyncExternalStore(session.store.subscribe, session.store.getSnapshot, session.store.getSnapshot);
  const uploading = useSyncExternalStore(uploader.uploading.subscribe, uploader.uploading.getSnapshot, uploader.uploading.getSnapshot);
  const appFlags = useSyncExternalStore(flags.subscribe, flags.getSnapshot, flags.getSnapshot);
  return summarize(status.connected, status.syncing, uploading, rows, sessionSnapshot, appFlags.updateRequired);
}
