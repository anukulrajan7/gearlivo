import { appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

export const measurementsFile = path.join(tmpdir(), 'client-sync-measurements.log');

export function percentile(values: readonly number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[index] ?? 0;
}

export function report(line: string): void {
  process.stderr.write(`[measure] ${line}\n`);
  appendFileSync(measurementsFile, `${line}\n`);
}
