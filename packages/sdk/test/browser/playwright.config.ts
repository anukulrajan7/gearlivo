import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: import.meta.dirname,
  testMatch: '*.spec.ts',
  timeout: 60_000,
  workers: 1,
  retries: 0,
  reporter: 'list',
  use: { baseURL: 'http://localhost:4173', browserName: 'chromium', headless: true, trace: 'on-first-retry' },
  webServer: {
    command: 'pnpm exec vite --config test/browser/vite.config.ts',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env['CI'],
    timeout: 60_000,
    cwd: `${import.meta.dirname}/../..`,
  },
});
