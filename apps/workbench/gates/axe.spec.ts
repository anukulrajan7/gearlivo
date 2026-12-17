import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import allowlist from './axe-allowlist.json' with { type: 'json' };
import { openStory } from './open-story.ts';
import { THEMES, listStories } from './stories.ts';

interface AllowEntry {
  story: string;
  rule: string;
  reason: string;
}

const entries = allowlist.entries as AllowEntry[];

// WCAG 2.1 A and AA only. Best-practice rules (for example "region") are not part of the conformance claim.
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

for (const story of listStories()) {
  for (const theme of THEMES) {
    test(`DST-049: ${story.id} has no axe violations in ${theme}`, async ({ page }) => {
      await openStory(page, story.id, { theme });
      const result = await new AxeBuilder({ page }).withTags(TAGS).analyze();
      const allowed = entries.filter((entry) => entry.story === story.id);
      const violations = result.violations.filter((violation) => !allowed.some((entry) => entry.rule === violation.id));
      const stale = allowed.filter((entry) => !result.violations.some((violation) => violation.id === entry.rule));
      expect(stale.map((entry) => `${entry.story}: ${entry.rule} no longer fails; remove it from axe-allowlist.json`)).toEqual([]);
      expect(
        violations.map((violation) => `${violation.id} (${violation.impact ?? 'n/a'}): ${violation.nodes.map((node) => node.target.join(' ')).join(' | ')}`),
      ).toEqual([]);
    });
  }
}
