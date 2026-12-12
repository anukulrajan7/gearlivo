import { memoizeLast } from '../memoize.ts';

export interface MoreBadge {
  readonly count: number;
  readonly text: string;
  // SHL-011: the tab's accessibility label carries the count. The key takes `count` from here; the tab renderer adds
  // `name` (the translated tab label), `index` and `total` because only it knows the tab position.
  readonly labelKey: 'shl.tab.more.a11y';
  readonly labelParams: { readonly count: number };
}

// SHL-011: the only badge in the tab bar. `unsyncedCount` is every queue row: queued, not accepted and held.
export const selectMoreBadge: (unsyncedCount: number) => MoreBadge | undefined = memoizeLast((unsyncedCount: number) =>
  unsyncedCount > 0 ? { count: unsyncedCount, text: String(unsyncedCount), labelKey: 'shl.tab.more.a11y' as const, labelParams: { count: unsyncedCount } } : undefined,
);
