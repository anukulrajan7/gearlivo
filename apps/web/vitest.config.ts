import { defineConfig, mergeConfig } from 'vitest/config';
import { baseConfig } from '@gearlivo/config/vitest';

export default mergeConfig(
  baseConfig,
  defineConfig({
    define: { __APP_VERSION__: JSON.stringify('0.0.0') },
    test: {
      environment: 'jsdom',
      include: ['test/**/*.test.{ts,tsx}', 'src/**/*.test.{ts,tsx}'],
      setupFiles: ['./test/setup.ts'],
      // The first test of a file pays for the lazy route imports; under a parallel turbo run that can pass 5 s.
      testTimeout: 20_000,
    },
  }),
);
