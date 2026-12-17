import { ASSET_STATES, assetSortKeys } from '@gearlivo/sdk';
import type { AssetListFilters, AssetSortKey } from '@gearlivo/sdk';
import { z } from 'zod';
import { addDays } from './org-date.ts';

export const pageSize = 50;
export const gradeValues = ['A', 'B', 'C', 'D'] as const;
export const custodianTypes = ['stock_location', 'staff', 'recipient', 'vendor'] as const;
export const warrantyWindows = ['30', '60', '90'] as const;
export const categories = ['laptop', 'desktop', 'monitor', 'accessory'] as const;

// The query-string decoder turns a canonical number such as 499 into a number; String() restores it exactly (007 and 1e3 stay strings).
export const searchText = z.union([z.string(), z.number()]).transform(String).optional().catch(undefined);
const text = searchText;

// CAT-032 and the plan: the URL is the source of truth for filter, sort and page. Home tiles link here with `state=inspection,repair` (CAT-049).
// Deferred on purpose: `label=` and `reservedWithinDays=` (CAT-033 derived labels, CAT-045 chips) need rental data that
// slice 1 does not sync. Unknown keys are dropped by this schema, so such a link shows the unfiltered list. See DESIGN-REVIEW.md.
export const assetSearchSchema = z.object({
  q: text,
  state: text,
  category: text,
  model: text,
  grade: text,
  custody: text,
  warranty: text,
  retired: text,
  sort: text,
  dir: text,
  page: text,
});

export type AssetSearch = z.infer<typeof assetSearchSchema>;

function oneOf<T extends string>(values: readonly T[], value: string | undefined): T | undefined {
  return values.find((entry) => entry === value);
}

export interface ListState {
  readonly q: string;
  readonly states: readonly (typeof ASSET_STATES)[number][];
  readonly category: (typeof categories)[number] | undefined;
  readonly model: string | undefined;
  readonly grade: (typeof gradeValues)[number] | undefined;
  readonly custody: (typeof custodianTypes)[number] | undefined;
  readonly warranty: (typeof warrantyWindows)[number] | undefined;
  readonly showRetired: boolean;
  readonly sort: AssetSortKey;
  readonly direction: 'asc' | 'desc';
  readonly page: number;
}

export function listStateOf(search: AssetSearch): ListState {
  const page = Number.parseInt(search.page ?? '1', 10);
  return {
    q: search.q?.trim() ?? '',
    states: (search.state ?? '')
      .split(',')
      .flatMap((value) => {
        const state = oneOf(ASSET_STATES, value.trim());
        return state === undefined ? [] : [state];
      })
      .filter((state, index, all) => all.indexOf(state) === index),
    category: oneOf(categories, search.category),
    model: search.model === undefined || search.model === '' ? undefined : search.model,
    grade: oneOf(gradeValues, search.grade),
    custody: oneOf(custodianTypes, search.custody),
    warranty: oneOf(warrantyWindows, search.warranty),
    showRetired: search.retired === '1',
    sort: oneOf(assetSortKeys, search.sort) ?? 'business_id',
    direction: search.dir === 'desc' ? 'desc' : 'asc',
    page: Number.isInteger(page) && page >= 1 ? page : 1,
  };
}

// `today` is the organization's calendar day (isoDayIn); the warranty window is [today, today + N days].
export function filtersOf(state: ListState, today: string): AssetListFilters {
  return {
    ...(state.states.length > 0 ? { states: state.states } : {}),
    excludeRetired: !state.showRetired,
    ...(state.category === undefined ? {} : { category: state.category }),
    ...(state.model === undefined ? {} : { modelId: state.model }),
    ...(state.grade === undefined ? {} : { grade: state.grade }),
    ...(state.custody === undefined ? {} : { custodianType: state.custody }),
    ...(state.warranty === undefined ? {} : { warrantyEndBetween: { from: today, to: addDays(today, Number(state.warranty)) } }),
    ...(state.q === '' ? {} : { search: state.q }),
  };
}

export function hasActiveFilter(state: ListState): boolean {
  return state.q !== '' || state.states.length > 0 || state.category !== undefined || state.model !== undefined || state.grade !== undefined || state.custody !== undefined || state.warranty !== undefined || state.showRetired;
}

// The search object for a changed filter: an empty value leaves the URL, and any change goes back to page 1.
export function searchWith(current: AssetSearch, change: Partial<Record<keyof AssetSearch, string | undefined>>): AssetSearch {
  const next: Record<string, string | undefined> = { ...current, ...change };
  if (!('page' in change)) next['page'] = undefined;
  return Object.fromEntries(Object.entries(next).filter(([, value]) => value !== undefined && value !== ''));
}
