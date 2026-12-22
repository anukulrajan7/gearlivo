import { defineConfig, devices } from '@playwright/test';
import { dockerDownMessage, ports, urls } from './src/config.ts';
import { dockerIsUp } from './src/docker.ts';

const dockerUp = dockerIsUp();
if (!dockerUp) process.stderr.write(`${dockerDownMessage}\n`);

// The stack server starts Postgres, Valkey, Mailpit, the API and PowerSync (src/run-stack.ts). Without Docker no server starts
// and every test skips with a message (src/fixtures.ts).
export default defineConfig({
  testDir: './specs',
  testMatch: '**/*.e2e.ts',
  globalSetup: './src/warm-up.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  use: { baseURL: urls.web, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: dockerUp
    ? [
        {
          command: 'tsx src/run-stack.ts',
          url: urls.ready,
          reuseExistingServer: true,
          timeout: 300_000,
          gracefulShutdown: { signal: 'SIGTERM', timeout: 120_000 },
          stdout: 'pipe',
          stderr: 'pipe',
        },
        {
          command: `pnpm --filter @gearlivo/web dev --port ${String(ports.web)}`,
          cwd: '../..',
          url: `http://localhost:${String(ports.web)}/sign-in`,
          reuseExistingServer: true,
          timeout: 120_000,
          gracefulShutdown: { signal: 'SIGTERM', timeout: 5_000 },
        },
      ]
    : [],
});
