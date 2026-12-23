import { readFile } from 'node:fs/promises';
import { expect, test } from '../src/fixtures.ts';
import { reserveRental } from '../src/rental-setup.ts';

test('RF-S10, RF-044, RF-047, RF-048, RF-055: draft an invoice from the rental, create its PDF and download it', async ({ workspace }) => {
  test.setTimeout(420_000);
  const space = await workspace();
  const { page } = space.owner;
  await reserveRental(page, space.orgName);
  const money = page.getByRole('region', { name: 'Money' });
  await expect(money.getByText('Nothing billed yet.')).toBeVisible({ timeout: 45_000 });

  // ₹1,500 is below the default approval point, so it is billed at once.
  await money.getByRole('button', { name: 'Propose charge' }).click();
  const charge = page.getByRole('dialog', { name: 'Propose a charge' });
  await charge.getByRole('combobox', { name: 'Kind' }).click();
  await page.getByRole('option', { name: 'Service' }).click();
  await charge.getByRole('textbox', { name: 'Amount (₹)' }).fill('1500');
  await expect(charge.getByText('Will be billed now')).toBeVisible({ timeout: 45_000 });
  await charge.getByRole('button', { name: 'Bill charge' }).click();
  await expect(charge).toBeHidden({ timeout: 45_000 });

  const open = page.getByRole('button', { name: 'New draft invoice' });
  await expect(open).not.toHaveAttribute('aria-disabled', 'true', { timeout: 45_000 });
  await open.click();
  const draft = page.getByRole('dialog', { name: 'New draft invoice' });
  await expect(draft).toContainText('DRAFT, not a tax invoice');
  await draft.getByRole('checkbox', { name: /Service/ }).check();
  await draft.getByRole('button', { name: 'Create draft' }).click();

  await expect(page).toHaveURL(/\/finance\/invoices\/[0-9a-f-]{36}$/, { timeout: 45_000 });
  const main = page.getByRole('main');
  await expect(main).toContainText('DRAFT, not a tax invoice');
  await expect(main).toContainText('Total (no tax)');
  await expect(page.getByRole('row', { name: /Service/ })).toContainText('1,500');

  const number = (await page.getByRole('heading', { level: 1 }).textContent()) ?? '';
  expect(number).toMatch(/^[A-Z]+-\d+$/);

  // The worker renders the PDF with a real browser and stores it.
  await page.getByRole('button', { name: 'Create PDF' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'PDF ready' })).toBeVisible({ timeout: 120_000 });
  const saved = page.waitForEvent('download', { timeout: 30_000 });
  const appUrl = page.url();
  await page.getByRole('button', { name: 'Download' }).click();
  const file = await saved;
  expect(file.suggestedFilename()).toContain(number);
  expect(page.url()).toBe(appUrl);
  const bytes = await readFile(await file.path());
  expect(bytes.subarray(0, 5).toString('latin1')).toBe('%PDF-');
});
