import type { Page } from '@playwright/test';
import { seedCustomer } from '../src/database.ts';
import { addAsset, addModel, expect, test } from '../src/fixtures.ts';

async function reserveRental(page: Page, orgName: string): Promise<void> {
  await addModel(page, 'Dell', 'Latitude 5440');
  await addAsset(page, 'Latitude 5440', `FN-${Date.now().toString(36).toUpperCase()}`);
  await seedCustomer(orgName, 'Sharma Traders', 'Asha Verma');

  await page.goto('/settings/rates');
  await page.getByRole('button', { name: 'Add rate' }).click();
  const rate = page.getByRole('dialog');
  await rate.getByRole('combobox', { name: /Model/ }).click();
  await page.getByRole('option', { name: /Latitude 5440/ }).click();
  await rate.getByRole('textbox', { name: /Rate/ }).fill('500');
  await rate.getByRole('textbox', { name: /Expected deposit/ }).fill('5000');
  await rate.getByRole('button', { name: 'Save rate' }).click();
  await expect(page.getByText('Rate saved')).toBeVisible({ timeout: 45_000 });

  await page.goto('/rentals/new');
  await page.getByRole('combobox', { name: /Customer/ }).click();
  await page.getByRole('option', { name: 'Sharma Traders' }).click();
  await page.getByRole('combobox', { name: /Who receives/ }).click();
  await page.getByRole('option', { name: 'Asha Verma' }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('combobox', { name: /Laptop model/ }).click();
  await page.getByRole('option', { name: /Latitude 5440/ }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByLabel('Start date').fill(new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10));
  await page.getByLabel('End date').fill(new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10));
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Price' })).toContainText('₹', { timeout: 45_000 });
  await page.getByRole('button', { name: /^Reserve for/ }).click();
  await expect(page).toHaveURL(/\/rentals\/[0-9a-f-]{36}$/, { timeout: 60_000 });
}

// A small service charge is under the approval point, so the owner bills it at once and the customer owes it.
async function billService(page: Page): Promise<void> {
  const money = page.getByRole('region', { name: 'Money' });
  await expect(money.getByText('Nothing billed yet.')).toBeVisible({ timeout: 45_000 });
  await money.getByRole('button', { name: 'Propose charge' }).click();
  const charge = page.getByRole('dialog', { name: 'Propose a charge' });
  await charge.getByRole('combobox', { name: 'Kind' }).click();
  await page.getByRole('option', { name: 'Service' }).click();
  await charge.getByRole('textbox', { name: 'Amount (₹)' }).fill('200');
  await expect(charge.getByRole('status').filter({ hasText: 'Will be billed now' })).toBeVisible({ timeout: 45_000 });
  await charge.getByRole('button', { name: 'Bill charge' }).click();
  await expect(charge).toBeHidden({ timeout: 45_000 });
}

test('RF-S03, RF-S04, RF-038, RF-039, RF-041, RF-060, RF-064: find who owes, open the statement and record the customer payment', async ({ workspace }) => {
  test.setTimeout(420_000);
  const space = await workspace();
  const { page } = space.owner;
  await reserveRental(page, space.orgName);
  await billService(page);

  await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Finance' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Receivables' })).toBeVisible();
  const table = page.getByRole('table', { name: 'Receivables' });
  await expect(table.getByRole('link', { name: 'Sharma Traders' })).toBeVisible({ timeout: 45_000 });
  await expect(page.getByText('excl. GST').first()).toBeVisible();

  const search = page.getByRole('searchbox', { name: 'Search by customer' });
  await search.fill('nobody');
  await expect(page).toHaveURL(/q=nobody/);
  await expect(page.getByRole('button', { name: 'Clear filters' })).toBeVisible({ timeout: 45_000 });
  await search.fill('Sharma');
  await table.getByRole('link', { name: 'Sharma Traders' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Sharma Traders' })).toBeVisible();
  await expect(page.getByText(/^Due now ₹200\.00 = Billed ₹200\.00 − Collected ₹0\.00/)).toBeVisible({ timeout: 45_000 });
  const entries = page.getByRole('table', { name: 'Entries' });
  await expect(entries).toContainText('Service', { timeout: 45_000 });

  await page.getByRole('button', { name: 'Record payment' }).click();
  const payment = page.getByRole('dialog', { name: 'Record payment' });
  const reference = `4${Date.now().toString().slice(-11)}`;
  await payment.getByRole('textbox', { name: 'UPI reference' }).fill(reference);
  await payment.getByRole('button', { name: /^Record ₹200/ }).click();
  await expect(payment).toBeHidden({ timeout: 45_000 });
  await expect(entries).toContainText(reference, { timeout: 45_000 });
  await expect(page.getByText(/^Due now ₹0\.00 = /)).toBeVisible({ timeout: 45_000 });

  await page.goto('/finance');
  await expect(page.getByText('No customer owes anything right now.')).toBeVisible({ timeout: 45_000 });
});
