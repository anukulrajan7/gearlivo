import { expect, test } from '@playwright/test';
import { openStory } from './open-story.ts';
import { SIZES, listStories } from './stories.ts';
import type { SizeName } from './stories.ts';

const sizes = Object.keys(SIZES) as SizeName[];

// DST-053: with en-XA (at least 40% longer text) no text container clips or overflows horizontally.
// A text node's nearest non-inline ancestor is the container that has to hold it.
function findOffenders(): string[] {
  const offenders: string[] = [];
  const seen = new Set<Element>();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    if ((node as Text).data.trim() === '') continue;
    let box: Element | null = node.parentElement;
    while (box !== null && getComputedStyle(box).display === 'inline') box = box.parentElement;
    if (box === null || seen.has(box)) continue;
    seen.add(box);
    const style = getComputedStyle(box);
    if (style.visibility === 'hidden' || box.getClientRects().length === 0) continue;
    const screenReaderOnly = style.position === 'absolute' && box.clientWidth <= 1;
    if (screenReaderOnly) continue;
    if (box.scrollWidth > box.clientWidth + 1) {
      const label = box.textContent.trim().slice(0, 40);
      offenders.push(`<${box.tagName.toLowerCase()}> "${label}" scrollWidth ${String(box.scrollWidth)} > clientWidth ${String(box.clientWidth)}`);
    }
  }
  if (document.documentElement.scrollWidth > window.innerWidth) {
    offenders.push(`page scrolls sideways: ${String(document.documentElement.scrollWidth)} > ${String(window.innerWidth)}`);
  }
  return offenders;
}

for (const story of listStories()) {
  for (const size of sizes) {
    test(`DST-053: ${story.id} has no text overflow in en-XA at ${size}`, async ({ page }) => {
      await openStory(page, story.id, { locale: 'en-XA', size });
      expect(await page.evaluate(findOffenders)).toEqual([]);
    });
  }
}
