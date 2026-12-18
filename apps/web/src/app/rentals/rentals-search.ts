import { RENTAL_STATUSES } from '@gearlivo/sdk';
import { z } from 'zod';
import { searchText } from '../asset-search.ts';

export const rentalsPageSize = 25;

// GP-S01: the status filter and the page live in the URL (STD-WEB-14); a value that is not a rental status is dropped.
export const rentalsSearchSchema = z.object({ status: searchText, page: searchText });

export type RentalsSearch = z.infer<typeof rentalsSearchSchema>;

export interface RentalsListState {
  readonly status: (typeof RENTAL_STATUSES)[number] | undefined;
  readonly page: number;
}

export function rentalsListStateOf(search: RentalsSearch): RentalsListState {
  const page = Number.parseInt(search.page ?? '1', 10);
  return {
    status: RENTAL_STATUSES.find((value) => value === search.status),
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}
