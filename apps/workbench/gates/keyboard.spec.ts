import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { focusRing } from './focus-ring.ts';
import { openStory } from './open-story.ts';
import { THEMES } from './stories.ts';

// DST-048: one keyboard path per interactive composite, driven with the real keyboard in the built Storybook.
// Tab order, Enter, Space, Escape and arrows per the documented key map; the focus ring is at least 3:1 (DS-036).

async function expectRing(page: Page, selector: string | null = null): Promise<void> {
  const ring = await focusRing(page, selector);
  expect(ring.source, 'the focused element shows an outline or ring').not.toBe('none');
  expect(ring.ratio, `focus ring ${ring.ring} on ${ring.background}`).toBeGreaterThanOrEqual(3);
}

async function expectFocused(locator: Locator): Promise<void> {
  await expect(locator).toBeFocused();
}

for (const theme of THEMES) {
  test.describe(`keyboard paths in ${theme}`, () => {
    test(`DST-048: Dialog (${theme}): Tab, trap, Escape and focus return`, async ({ page }) => {
      await openStory(page, 'primitives-overlays--dialog-closed', { theme });
      const trigger = page.getByRole('button', { name: 'Add model' });
      await page.keyboard.press('Tab');
      await expectFocused(trigger);
      await expectRing(page);
      await page.keyboard.press('Enter');
      const dialog = page.getByRole('dialog', { name: 'Add model' });
      await expect(dialog).toBeVisible();
      await expectFocused(page.getByRole('textbox', { name: 'Model name' }));
      const order: string[] = [];
      for (let step = 0; step < 4; step += 1) {
        await page.keyboard.press('Tab');
        order.push(
          await page.evaluate(() => {
            const active = document.activeElement;
            const text = active?.textContent.trim();
            return text !== undefined && text !== '' ? text : (active?.getAttribute('aria-label') ?? active?.tagName ?? '');
          }),
        );
        expect(await dialog.evaluate((node) => node.contains(document.activeElement))).toBe(true);
      }
      expect(order).toEqual(['Cancel', 'Save', 'Close', 'INPUT']);
      await expectRing(page);
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expectFocused(trigger);
    });

    test(`DST-048: AlertDialog (${theme}): focus starts on Cancel, Tab, Escape, focus return`, async ({ page }) => {
      await openStory(page, 'primitives-overlays--alert-dialog-closed', { theme });
      const trigger = page.getByRole('button', { name: 'Discard' });
      await page.keyboard.press('Tab');
      await expectFocused(trigger);
      await page.keyboard.press('Space');
      const dialog = page.getByRole('alertdialog', { name: 'Discard changes?' });
      await expect(dialog).toBeVisible();
      await expectFocused(dialog.getByRole('button', { name: 'Cancel' }));
      await expectRing(page);
      await page.keyboard.press('Tab');
      await expectFocused(dialog.getByRole('button', { name: 'Discard' }));
      await page.keyboard.press('Tab');
      await expectFocused(dialog.getByRole('button', { name: 'Cancel' }));
      await page.keyboard.press('Shift+Tab');
      await expectFocused(dialog.getByRole('button', { name: 'Discard' }));
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expectFocused(trigger);
    });

    test(`DST-048: Sheet (${theme}): Tab, trap, Escape and focus return`, async ({ page }) => {
      await openStory(page, 'primitives-overlays--sheet-closed', { theme });
      const trigger = page.getByRole('button', { name: 'Filters' });
      await page.keyboard.press('Tab');
      await expectFocused(trigger);
      await page.keyboard.press('Enter');
      const sheet = page.getByRole('dialog', { name: 'Filters' });
      await expect(sheet).toBeVisible();
      for (let step = 0; step < 6; step += 1) {
        await page.keyboard.press('Tab');
        expect(await sheet.evaluate((node) => node.contains(document.activeElement))).toBe(true);
      }
      await expectRing(page);
      await page.keyboard.press('Escape');
      await expect(sheet).toBeHidden();
      await expectFocused(trigger);
    });

    test(`DST-048: DropdownMenu (${theme}): open, arrows, Home and End, Escape, focus return`, async ({ page }) => {
      await openStory(page, 'primitives-overlays--dropdown-menu-closed', { theme });
      const trigger = page.getByRole('button', { name: 'More actions' });
      await page.keyboard.press('Tab');
      await expectFocused(trigger);
      await expectRing(page);
      await page.keyboard.press('Enter');
      const menu = page.getByRole('menu');
      await expect(menu).toBeVisible();
      await expectFocused(menu.getByRole('menuitem', { name: 'Edit' }));
      await expectRing(page);
      await page.keyboard.press('ArrowDown');
      await expectFocused(menu.getByRole('menuitem', { name: 'Duplicate' }));
      await page.keyboard.press('End');
      await expectFocused(menu.getByRole('menuitem', { name: 'Remove' }));
      await page.keyboard.press('ArrowUp');
      await expectFocused(menu.getByRole('menuitem', { name: 'Duplicate' }));
      await page.keyboard.press('Home');
      await expectFocused(menu.getByRole('menuitem', { name: 'Edit' }));
      await page.keyboard.press('Escape');
      await expect(menu).toBeHidden();
      await expectFocused(trigger);
    });

    test(`DST-048: Select (${theme}): open, arrows, Enter selects, Escape, focus return`, async ({ page }) => {
      await openStory(page, 'primitives-overlays--select-closed', { theme });
      const trigger = page.getByRole('combobox', { name: 'Grade' });
      await page.keyboard.press('Tab');
      await expectFocused(trigger);
      await expectRing(page);
      await expect(trigger).toHaveText('A');
      await page.keyboard.press('Enter');
      const list = page.getByRole('listbox');
      await expect(list).toBeVisible();
      await expectFocused(list.getByRole('option', { name: 'A' }));
      await expectRing(page);
      await page.keyboard.press('ArrowDown');
      await expectFocused(list.getByRole('option', { name: 'B' }));
      await page.keyboard.press('ArrowDown');
      await expectFocused(list.getByRole('option', { name: 'C' }));
      await page.keyboard.press('Enter');
      await expect(list).toBeHidden();
      await expect(trigger).toHaveText('C');
      await expectFocused(trigger);
      await page.keyboard.press('Space');
      await expect(page.getByRole('listbox')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('listbox')).toBeHidden();
      await expectFocused(trigger);
    });

    test(`DST-048: DataTable (${theme}): Tab order, Enter and Space sort, aria-sort follows`, async ({ page }) => {
      await openStory(page, 'composites-datatable--comfortable', { theme });
      const search = page.getByRole('textbox');
      const serial = page.getByRole('button', { name: 'Serial' });
      const model = page.getByRole('button', { name: 'Model' });
      await page.keyboard.press('Tab');
      await expectFocused(search);
      await page.keyboard.press('Tab');
      await expectFocused(serial);
      await expectRing(page);
      await page.keyboard.press('Tab');
      await expectFocused(model);
      await page.keyboard.press('Shift+Tab');
      await expectFocused(serial);
      const serialHeader = page.getByRole('columnheader', { name: 'Serial' });
      await page.keyboard.press('Enter');
      await expect(serialHeader).toHaveAttribute('aria-sort', 'ascending');
      await page.keyboard.press('Space');
      await expect(serialHeader).toHaveAttribute('aria-sort', 'descending');
      await expect(page.locator('[data-sort-announcement]')).toHaveText('Sorted by Serial, descending');
      await page.keyboard.press('Tab');
      await page.keyboard.press('Tab');
      await expectFocused(page.getByRole('button', { name: 'Previous page' }));
      await page.keyboard.press('Tab');
      await expectFocused(page.getByRole('button', { name: 'Next page' }));
    });

    test(`DST-048, DST-063: OtpInput (${theme}): one Tab stop, digits fill cells, Backspace, non-digits ignored`, async ({ page }) => {
      await openStory(page, 'composites-otpinput--empty', { theme });
      const input = page.getByRole('textbox', { name: 'Enter your code' });
      await expect(input).toHaveAttribute('autocomplete', 'one-time-code');
      await expect(input).toHaveAttribute('inputmode', 'numeric');
      await page.keyboard.press('Tab');
      await expectFocused(input);
      await page.keyboard.type('48a2');
      await expect(input).toHaveValue('482');
      await expectRing(page, '[data-slot="input-otp-slot"][data-active="true"]');
      await page.keyboard.press('Backspace');
      await expect(input).toHaveValue('48');
      await page.keyboard.type('9150');
      await expect(input).toHaveValue('489150');
      await page.keyboard.press('Tab');
      await expect(input).not.toBeFocused();
    });

    test(`DST-048: ConfirmDangerous (${theme}): focus starts on Cancel, Tab cycle, Escape, focus return`, async ({ page }) => {
      await openStory(page, 'composites-confirmdangerous--closed', { theme });
      const trigger = page.getByRole('button', { name: 'Remove' });
      await page.keyboard.press('Tab');
      await expectFocused(trigger);
      await expectRing(page);
      await page.keyboard.press('Enter');
      const dialog = page.getByRole('alertdialog', { name: 'Remove this member?' });
      await expect(dialog).toBeVisible();
      await expectFocused(dialog.getByRole('button', { name: 'Cancel' }));
      await expectRing(page);
      await page.keyboard.press('Tab');
      await expectFocused(dialog.getByRole('button', { name: 'Remove' }));
      await expectRing(page);
      await page.keyboard.press('Tab');
      await expectFocused(dialog.getByRole('button', { name: 'Cancel' }));
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expectFocused(trigger);
    });

    test(`DST-048: ConfirmDangerous (${theme}): Enter on Confirm closes it and returns focus`, async ({ page }) => {
      await openStory(page, 'composites-confirmdangerous--closed', { theme });
      await page.keyboard.press('Tab');
      await page.keyboard.press('Enter');
      const dialog = page.getByRole('alertdialog');
      await page.keyboard.press('Tab');
      await page.keyboard.press('Enter');
      await expect(dialog).toBeHidden();
      await expectFocused(page.getByRole('button', { name: 'Remove' }));
    });

    test(`DST-048: ConfirmDangerous needs a connection (${theme}): Confirm stays reachable and does nothing`, async ({ page }) => {
      await openStory(page, 'composites-confirmdangerous--needs-connection', { theme });
      const dialog = page.getByRole('alertdialog');
      await expect(dialog).toBeVisible();
      await page.keyboard.press('Tab');
      const confirm = dialog.getByRole('button', { name: 'Remove' });
      await expectFocused(confirm);
      await expect(confirm).toHaveAttribute('aria-disabled', 'true');
      await page.keyboard.press('Enter');
      await expect(dialog).toBeVisible();
    });
  });
}
