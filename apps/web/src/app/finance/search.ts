import { z } from 'zod';
import { searchText } from '../asset-search.ts';

export const receivablesPageSize = 50;

// RF-041, STD-WEB-13: the search and the page live in the URL; the server read runs them.
export const receivablesSearchSchema = z.object({ q: searchText, page: searchText });

export type ReceivablesSearch = z.infer<typeof receivablesSearchSchema>;

export function receivablesStateOf(search: ReceivablesSearch): { readonly q: string; readonly page: number } {
  const page = Number.parseInt(search.page ?? '1', 10);
  return { q: search.q?.trim() ?? '', page: Number.isNaN(page) || page < 1 ? 1 : page };
}

// A new search starts on the first page.
export function receivablesSearchWith(previous: ReceivablesSearch, change: Partial<Record<keyof ReceivablesSearch, string | undefined>>): ReceivablesSearch {
  const next: ReceivablesSearch = { ...previous, ...change };
  if (!('page' in change)) next.page = undefined;
  return Object.fromEntries(Object.entries(next).filter(([, value]) => value !== undefined && value !== ''));
}

// An emptied date field is kept as '' so the form can say so; an absent one takes the default range.
export const statementSearchSchema = z.object({ from: searchText, to: searchText });

const isoDate = z.iso.date();

export function isStatementRange(from: string, to: string): boolean {
  return isoDate.safeParse(from).success && isoDate.safeParse(to).success && from <= to;
}
