import { spawnSync } from 'node:child_process';

let cached: boolean | undefined;

export function dockerIsUp(): boolean {
  cached ??= spawnSync('docker', ['info'], { stdio: 'ignore', timeout: 15_000 }).status === 0;
  return cached;
}
