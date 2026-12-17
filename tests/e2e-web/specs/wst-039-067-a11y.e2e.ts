import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { inviteMember, signIn, test, expect, uniqueEmail } from '../src/fixtures.ts';

async function axeViolations(page: Page): Promise<string[]> {
  const result = await new AxeBuilder({ page }).analyze();
  return result.violations.map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(' | ')}`);
}

// Text at 200%: the page text is scaled through the root font size, then nothing may scroll sideways.
async function expectNoSidewaysScrollAtDoubleText(page: Page): Promise<void> {
  await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
  const overflow = await page.evaluate<number>('document.documentElement.scrollWidth - document.documentElement.clientWidth');
  expect(overflow).toBeLessThanOrEqual(1);
}

test('WST-039: the team list, the invite dialog and a member page have no axe violations and keep working with text at 200%', async ({ workspace, joinWorkspace }) => {
  const space = await workspace();
  const { page } = space.owner;
  const member = await joinWorkspace(space, 'warehouse', 'wh');

  await page.goto('/settings/team');
  const row = page.getByRole('table', { name: 'Team members' }).getByRole('row').filter({ hasText: member.email });
  await expect(row).toBeVisible({ timeout: 45_000 });
  expect(await axeViolations(page)).toEqual([]);

  await page.getByRole('button', { name: 'Invite member' }).click();
  await expect(page.getByRole('dialog', { name: 'Invite a team member' })).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);
  await page.getByRole('button', { name: 'Cancel' }).click();

  await row.getByRole('link').click();
  await expect(page.getByRole('button', { name: 'Remove from team' })).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);
  await expectNoSidewaysScrollAtDoubleText(page);
});

test('WST-067: the create-workspace form with an invite card has no axe violations, a sensible keyboard order, linked errors and no sideways scroll at 200%', async ({ workspace, actor }) => {
  const space = await workspace();
  const invitee = await actor(uniqueEmail('sana'));
  await inviteMember(space.owner.page, invitee.email, 'warehouse');
  const { page } = invitee;
  await page.goto('/sign-in');
  await signIn(page, invitee.email);
  await expect(page.getByRole('region', { name: "You've been invited" })).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);

  await page.getByRole('textbox', { name: /Business name/ }).focus();
  const order = [
    page.getByRole('combobox', { name: /Timezone/ }),
    page.getByRole('textbox', { name: /Business contact email/ }),
    page.getByRole('textbox', { name: /Business phone/ }),
    page.getByRole('combobox', { name: /How many laptops/ }),
    page.getByRole('radio', { name: /My file/ }),
    page.getByRole('checkbox', { name: /I accept the Terms of Service/ }),
  ];
  for (const stop of order) {
    await page.keyboard.press('Tab');
    await expect(stop).toBeFocused();
  }

  await page.getByRole('checkbox', { name: /I accept the Terms of Service/ }).check();
  await page.getByRole('button', { name: 'Create workspace' }).click();
  const summary = page.getByRole('alert').filter({ hasText: 'Fix 1 problem to continue' });
  await expect(summary).toBeFocused();
  const name = page.getByRole('textbox', { name: /Business name/ });
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await expect(name).toHaveAccessibleDescription('Fill in this field.');
  expect(await axeViolations(page)).toEqual([]);
  await expectNoSidewaysScrollAtDoubleText(page);
});
