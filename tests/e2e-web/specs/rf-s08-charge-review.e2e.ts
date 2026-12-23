import type { Locator, Page } from '@playwright/test';
import { expect, test } from '../src/fixtures.ts';
import { reserveRental } from '../src/rental-setup.ts';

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
