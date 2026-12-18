import { chromium } from '@playwright/test';
import type { FullConfig } from '@playwright/test';
import { dockerIsUp } from './docker.ts';

// The first request to the Vite dev server pre-bundles dependencies and can reload the page mid-test. One visit here pays that cost once.
export default async function warmUp(config: FullConfig): Promise<void> {
  if (!dockerIsUp()) return;
  const baseURL = config.projects[0]?.use.baseURL;
  if (baseURL === undefined) return;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(`${baseURL}/sign-in`);
    await page.getByRole('heading', { level: 1, name: 'Sign in to Gearlivo' }).waitFor({ timeout: 90_000 });
    // --- link (S2-T19) --- the recipient entry is its own page, so Vite pre-bundles its dependencies on first load too.
    await page.goto(`${baseURL}/l/warm-up`);
    await page.getByRole('heading', { level: 1, name: "This link isn't working" }).waitFor({ timeout: 90_000 });
  } finally {
    await browser.close();
  }
}
