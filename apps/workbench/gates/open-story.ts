import type { Page } from '@playwright/test';
import { SIZES } from './stories.ts';
import type { Locale, SizeName, Theme } from './stories.ts';

export interface OpenOptions {
  theme?: Theme;
  locale?: Locale;
  size?: SizeName;
}

// Storybook sets sb-show-main on the body when the story rendered and sb-show-errordisplay when it threw.
export async function openStory(page: Page, id: string, { theme = 'light', locale = 'en-IN', size = 'regular' }: OpenOptions = {}): Promise<void> {
  await page.setViewportSize(SIZES[size]);
  await page.goto(`/iframe.html?id=${id}&viewMode=story&globals=theme:${theme};locale:${locale}`);
  await page.waitForSelector('body.sb-show-main, body.sb-show-errordisplay', { state: 'attached' });
  const failed = await page.evaluate(() => document.body.classList.contains('sb-show-errordisplay'));
  if (failed) {
    const message = await page.locator('#error-message').innerText();
    throw new Error(`Story ${id} failed to render: ${message}`);
  }
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(() => { requestAnimationFrame(resolve); }));
  });
}
