import { memoizeLast } from '../memoize.ts';

export interface MoreBadge {
  readonly count: number;
  readonly text: string;
  // The tab's accessibility label carries the count (SHL-011); the words live in i18n.
  readonly labelKey: 'shl.tab.moreWaiting';
  readonly labelParams: { readonly count: number };
}

// SHL-011: the only badge in the tab bar. `unsyncedCount` is every queue row: queued, not accepted and held.
export const selectMoreBadge: (unsyncedCount: number) => MoreBadge | undefined = memoizeLast((unsyncedCount: number) =>
  unsyncedCount > 0 ? { count: unsyncedCount, text: String(unsyncedCount), labelKey: 'shl.tab.moreWaiting' as const, labelParams: { count: unsyncedCount } } : undefined,
);
