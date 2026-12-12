import type { Row } from './sync-adapter.ts';

export function text(row: Row, key: string): string | undefined {
  const value = row[key];
  return typeof value === 'string' ? value : undefined;
}

export function textOrNull(row: Row, key: string): string | null {
  return text(row, key) ?? null;
}

export function num(row: Row, key: string): number | undefined {
  const value = row[key];
  return typeof value === 'number' ? value : undefined;
}
