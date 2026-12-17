import { defineConfig } from '@playwright/test';

const PORT = 6007;

// DS-OQ-10: baselines are self-hosted in this repo, Chromium only. The platform stays in the file name, because
// glyph rendering differs between macOS and Linux; CI adds its own set (see README).
export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  snapshotPathTemplate: '{testDir}/baselines/{arg}-{platform}{ext}',
  fullyParallel: true,
  forbidOnly: process.env['CI'] !== undefined,
  retries: 0,
  reporter: [['list']],
  timeout: 30_000,
  expect: { toHaveScreenshot: { animations: 'disabled', caret: 'hide', maxDiffPixelRatio: 0.0005 } },
  use: {
    baseURL: `http://127.0.0.1:${String(PORT)}`,
    browserName: 'chromium',
    locale: 'en-IN',
    timezoneId: 'Asia/Kolkata',
    colorScheme: 'light',
    reducedMotion: 'reduce',
    deviceScaleFactor: 1,
  },
  webServer: {
    command: 'node serve.ts',
    cwd: import.meta.dirname,
    url: `http://127.0.0.1:${String(PORT)}/iframe.html`,
    env: { GATES_PORT: String(PORT) },
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
