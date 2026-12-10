import { defineConfig, mergeConfig } from 'vitest/config';
import { baseConfig } from '@gearlivo/config/vitest';

export default mergeConfig(
  baseConfig,
  defineConfig({
    test: {
      globalSetup: ['./test/global-setup.ts'],
      testTimeout: 60_000,
      hookTimeout: 180_000,
    },
  }),
);
