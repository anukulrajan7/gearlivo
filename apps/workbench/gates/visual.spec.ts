import { expect, test } from '@playwright/test';
import { openStory } from './open-story.ts';
import { SIZES, THEMES, listStories } from './stories.ts';
import type { SizeName } from './stories.ts';

const sizes = Object.keys(SIZES) as SizeName[];

// DST-056: every story, light and dark, compact and regular. DST-053: the en-XA pseudo-locale, light, compact.
for (const story of listStories()) {
  for (const theme of THEMES) {
    for (const size of sizes) {
      test(`DST-056: ${story.id} ${theme} ${size} matches its baseline`, async ({ page }) => {
        await openStory(page, story.id, { theme, size });
        await expect(page).toHaveScreenshot(`${story.id}--${theme}--${size}.png`);
      });
    }
  }
  test(`DST-053: ${story.id} en-XA light compact matches its baseline`, async ({ page }) => {
    await openStory(page, story.id, { locale: 'en-XA', size: 'compact' });
    await expect(page).toHaveScreenshot(`${story.id}--en-XA--compact.png`);
  });
}
