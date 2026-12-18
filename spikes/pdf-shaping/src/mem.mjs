import { readFileSync } from 'node:fs';

export function peakMemoryMiB() {
  for (const p of ['/sys/fs/cgroup/memory.peak', '/sys/fs/cgroup/memory/memory.max_usage_in_bytes']) {
    try {
      return Math.round(Number(readFileSync(p, 'utf8')) / 1048576);
    } catch {}
  }
  return null;
}
