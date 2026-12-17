import { describe, expect, it } from 'vitest';
import { isBelowMinVersion, updateRequiredFor } from '../../src/core/client-config.ts';

describe('client config version gate', () => {
  it('SHL-029: compares major, minor and patch left to right', () => {
    expect(isBelowMinVersion('0.9.9', '1.0.0')).toBe(true);
    expect(isBelowMinVersion('1.2.3', '1.2.3')).toBe(false);
    expect(isBelowMinVersion('1.10.0', '1.9.0')).toBe(false);
    expect(isBelowMinVersion('1.2', '1.2.1')).toBe(true);
  });

  it('SHL-029: reads the minimum for the platform asked', () => {
    const config = { min_app_version: { android: '9.0.0', ios: '9.0.0', web: '0.1.0' } };
    expect(updateRequiredFor(config, 'web', '0.0.0')).toBe(true);
    expect(updateRequiredFor(config, 'web', '0.1.0')).toBe(false);
  });
});
