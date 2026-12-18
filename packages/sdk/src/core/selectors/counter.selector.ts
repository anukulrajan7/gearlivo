import { memoizeLast } from '../memoize.ts';
import { text } from '../rows.ts';
import type { Row } from '../sync-adapter.ts';
import { parseJson } from './json.ts';

export interface LineAccessory {
  readonly name: string;
}

export type LineAccessories = ReadonlyMap<string, readonly LineAccessory[]>;

function namesOf(value: unknown): readonly LineAccessory[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry: unknown): LineAccessory[] => {
    const name = typeof entry === 'object' && entry !== null ? (entry as Record<string, unknown>)['name'] : undefined;
    return typeof name === 'string' && name.trim() !== '' ? [{ name }] : [];
  });
}

// GP-012: every accessory of the model is required, so the list is the model's list.
export const selectLineAccessories: (rows: readonly Row[]) => LineAccessories = memoizeLast((rows: readonly Row[]) => {
  const byLine = new Map<string, readonly LineAccessory[]>();
  for (const row of rows) {
    const lineId = text(row, 'rental_line_id');
    if (lineId !== undefined) byLine.set(lineId, namesOf(parseJson(row['required_accessories'])));
  }
  return byLine;
});
