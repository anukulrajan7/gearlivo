import type { ClientConfig } from '@gearlivo/contracts';

function parts(version: string): readonly number[] {
  return version.split('.').map((part) => Number.parseInt(part, 10) || 0);
}

// SHL-OQ-03: the app is below the minimum when any of major, minor, patch is lower, compared left to right.
export function isBelowMinVersion(current: string, minimum: string): boolean {
  const have = parts(current);
  const need = parts(minimum);
  for (let index = 0; index < Math.max(have.length, need.length); index += 1) {
    const a = have[index] ?? 0;
    const b = need[index] ?? 0;
    if (a !== b) return a < b;
  }
  return false;
}

export function updateRequiredFor(config: ClientConfig, platform: keyof ClientConfig['min_app_version'], current: string): boolean {
  return isBelowMinVersion(current, config.min_app_version[platform]);
}
