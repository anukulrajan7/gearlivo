import { z } from 'zod';
import { searchText } from '../asset-search.ts';

export const customerPageSize = 50;

// CUR-036 and STD-WEB-13: search, filters and page live in the URL; the replica query runs them (server-side in the sense of the SDK, never in JS).
export const customerSearchSchema = z.object({
  q: searchText,
  devices: searchText,
  unverified: searchText,
  page: searchText,
});

export type CustomerSearch = z.infer<typeof customerSearchSchema>;

export interface CustomerListState {
  readonly q: string;
  readonly hasDevices: boolean;
  readonly unverified: boolean;
  readonly page: number;
}

export function customerListStateOf(search: CustomerSearch): CustomerListState {
  const page = Number.parseInt(search.page ?? '1', 10);
  return { q: search.q?.trim() ?? '', hasDevices: search.devices === '1', unverified: search.unverified === '1', page: Number.isNaN(page) || page < 1 ? 1 : page };
}

export function hasCustomerFilter(state: CustomerListState): boolean {
  return state.q !== '' || state.hasDevices || state.unverified;
}

export function customerSearchWith(previous: CustomerSearch, change: Partial<Record<keyof CustomerSearch, string | undefined>>): CustomerSearch {
  const next: CustomerSearch = { ...previous, ...change };
  if (!('page' in change)) next.page = undefined;
  return Object.fromEntries(Object.entries(next).filter(([, value]) => value !== undefined && value !== ''));
}
