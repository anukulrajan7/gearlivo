import type { Locator, Page } from '@playwright/test';
import { seedCustomer } from '../src/database.ts';
import { addAsset, addModel, expect, test } from '../src/fixtures.ts';

async function reserveRental(page: Page, orgName: string): Promise<void> {
  await addModel(page, 'Dell', 'Latitude 5440');
  await addAsset(page, 'Latitude 5440', `RF-${Date.now().toString(36).toUpperCase()}`);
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

// ₹2,500 is above the default "charges and fees" point of ₹2,000, so the charge waits for a decision.
async function proposeService(page: Page, money: Locator): Promise<string> {
  await money.getByRole('button', { name: 'Propose charge' }).click();
  const dialog = page.getByRole('dialog', { name: 'Propose a charge' });
  await dialog.getByRole('combobox', { name: 'Kind' }).click();
  await page.getByRole('option', { name: 'Service' }).click();
  await dialog.getByRole('textbox', { name: 'Amount (₹)' }).fill('2500');
  await expect(dialog.getByRole('status').filter({ hasText: 'Needs approval' })).toBeVisible({ timeout: 45_000 });
  const answered = page.waitForResponse((response) => response.url().endsWith('/v1/commands/batch') && (response.request().postData() ?? '').includes('charge.propose'));
  await dialog.getByRole('button', { name: 'Propose charge' }).click();
  const body = (await (await answered).json()) as { results: { result: { charge_id: string } }[] };
  await expect(dialog).toBeHidden({ timeout: 45_000 });
  return body.results[0]?.result.charge_id ?? '';
}

test('RF-S08, RF-026, RF-027, RF-057, RF-061, WSP-053: a solo owner approves from the rental, and withdraws from the link and the approvals page', async ({ workspace }) => {
  test.setTimeout(420_000);
  const space = await workspace();
  const { page } = space.owner;
  await reserveRental(page, space.orgName);
  const rentalUrl = page.url();
  const money = page.getByRole('region', { name: 'Money' });
  await expect(money.getByText('Nothing billed yet.')).toBeVisible({ timeout: 45_000 });

  await proposeService(page, money);
  await money.getByRole('button', { name: /^Review Service/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Review charge' });
  await expect(sheet.getByRole('region', { name: 'Approval rule' })).toContainText('Policy version', { timeout: 45_000 });
  await sheet.getByRole('button', { name: 'Approve and bill' }).click();
  const solo = page.getByRole('dialog', { name: 'Approve your own charge?' });
  await solo.getByRole('textbox', { name: /Reason/ }).fill('Only owner in this workspace');
  await solo.getByRole('checkbox').check();
  await solo.getByRole('button', { name: 'Approve' }).click();
  await expect(sheet).toBeHidden({ timeout: 45_000 });
  await expect(money.getByRole('status').filter({ hasText: 'Charge approved and billed' })).toBeVisible();
  await expect(money.getByRole('group', { name: /^Billed/ })).toContainText('Self-approved', { timeout: 45_000 });

  const linked = await proposeService(page, money);
  await page.goto(`/finance/charges/${linked}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Review charge' })).toBeVisible();
  await page.getByRole('button', { name: 'Withdraw' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Withdraw' }).click();
  await expect(money.getByRole('status').filter({ hasText: 'Charge withdrawn' })).toBeVisible({ timeout: 45_000 });
  expect(page.url()).toBe(rentalUrl);

  await proposeService(page, money);
  await page.goto('/actions/approvals');
  await page.getByRole('button', { name: /^Review Service/ }).click({ timeout: 45_000 });
  await sheet.getByRole('button', { name: 'Withdraw' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Withdraw' }).click();
  await expect(sheet).toBeHidden({ timeout: 45_000 });
  await expect(page.getByText('Nothing is waiting for your approval.')).toBeVisible({ timeout: 45_000 });
});
