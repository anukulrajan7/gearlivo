import { defineConfig, mergeConfig } from 'vitest/config';
import { baseConfig } from '@gearlivo/config/vitest';

export default mergeConfig(
  baseConfig,
  defineConfig({
    test: {
      globalSetup: ['./test/global-setup.ts'],
      testTimeout: 90_000,
      hookTimeout: 240_000,
      fileParallelism: false,
    },
  }),
);
