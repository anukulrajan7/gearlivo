import { Valkey } from 'iovalkey';
import { inject } from 'vitest';

// Test files run in parallel workers against one shared Valkey. Each worker gets its own logical db (1..15),
// so flushdb and key scans in one file never touch another file's keys.
export function connectTestValkey(): Valkey {
  const worker = Number(process.env['VITEST_POOL_ID'] ?? '1');
  return new Valkey(inject('valkeyUrl'), { db: (worker % 15) + 1 });
}
