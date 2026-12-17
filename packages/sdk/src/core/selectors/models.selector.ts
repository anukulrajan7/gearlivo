import { memoizeLast } from '../memoize.ts';
import { num, text, textOrNull } from '../rows.ts';
import type { Row } from '../sync-adapter.ts';
import { parseJson } from './json.ts';

export interface RequiredAccessory {
  readonly name: string;
  readonly quantity: number;
}

export interface ExtraSpec {
  readonly label: string;
  readonly value: string;
}

export interface ModelListItem {
  readonly id: string;
  readonly category: string;
  readonly make: string;
  readonly name: string;
  readonly archived: boolean;
  readonly rowVersion: number;
  readonly unitCount: number;
  readonly accessoryCount: number;
}

export interface ModelDetail extends ModelListItem {
  readonly specs: Readonly<Record<string, unknown>>;
  readonly extraSpecs: readonly ExtraSpec[];
  readonly requiredAccessories: readonly RequiredAccessory[];
}

export function toRequiredAccessories(row: Row, key: string): readonly RequiredAccessory[] {
  const value = parseJson(row[key]);
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry: unknown): RequiredAccessory[] => {
    if (typeof entry !== 'object' || entry === null) return [];
    const { name, quantity } = entry as Record<string, unknown>;
    return typeof name === 'string' && typeof quantity === 'number' ? [{ name, quantity }] : [];
  });
}

export function toExtraSpecs(row: Row, key: string): readonly ExtraSpec[] {
  const value = parseJson(row[key]);
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry: unknown): ExtraSpec[] => {
    if (typeof entry !== 'object' || entry === null) return [];
    const { label, value: text } = entry as Record<string, unknown>;
    return typeof label === 'string' && typeof text === 'string' ? [{ label, value: text }] : [];
  });
}

export function toSpecValues(row: Row, key: string): Readonly<Record<string, unknown>> {
  const value = parseJson(row[key]);
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function toModelItem(row: Row): ModelListItem {
  return {
    id: text(row, 'id') ?? '',
    category: text(row, 'category') ?? '',
    make: text(row, 'make') ?? '',
    name: text(row, 'name') ?? '',
    archived: textOrNull(row, 'archived_at') !== null,
    rowVersion: num(row, 'row_version') ?? 1,
    unitCount: num(row, 'unit_count') ?? 0,
    accessoryCount: toRequiredAccessories(row, 'required_accessories').length,
  };
}

export const selectModelList: (rows: readonly Row[]) => readonly ModelListItem[] = memoizeLast((rows: readonly Row[]) => rows.map(toModelItem));

export const selectModelDetail: (rows: readonly Row[]) => ModelDetail | undefined = memoizeLast((rows: readonly Row[]): ModelDetail | undefined => {
  const row = rows[0];
  if (!row) return undefined;
  return {
    ...toModelItem(row),
    specs: toSpecValues(row, 'specs'),
    extraSpecs: toExtraSpecs(row, 'extra_specs'),
    requiredAccessories: toRequiredAccessories(row, 'required_accessories'),
  };
});

export interface StateCount {
  readonly state: string;
  readonly total: number;
}

export const selectModelStateCounts: (rows: readonly Row[]) => readonly StateCount[] = memoizeLast((rows: readonly Row[]) =>
  rows.map((row) => ({ state: text(row, 'state') ?? '', total: num(row, 'total') ?? 0 })),
);
