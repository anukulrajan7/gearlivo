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

async function recordOverpayment(page: Page, money: Locator, amount: string, reference: string): Promise<Locator> {
  await money.getByRole('button', { name: 'Record payment' }).click();
  const dialog = page.getByRole('dialog', { name: 'Record payment' });
  await dialog.getByRole('radio', { name: 'Other amount' }).check();
  await dialog.getByRole('textbox', { name: 'Amount (₹)' }).fill(amount);
  await dialog.getByRole('textbox', { name: 'UPI reference' }).fill(reference);
  await expect(dialog.getByRole('status')).toContainText('Balance after this payment');
  await dialog.getByRole('button', { name: /^Record ₹/ }).click();
  return dialog;
}

test('RF-S09, RF-S07, RF-S05, RF-S06, RF-052, RF-053, RF-060, RF-062, RF-064: propose a charge, record a payment with its prompts, reverse it', async ({ workspace }) => {
  test.setTimeout(420_000);
  const space = await workspace();
  const { page } = space.owner;
  await reserveRental(page, space.orgName);
  const money = page.getByRole('region', { name: 'Money' });
  await expect(money.getByText('Nothing billed yet.')).toBeVisible({ timeout: 45_000 });

  await money.getByRole('button', { name: 'Propose charge' }).click();
  const charge = page.getByRole('dialog', { name: 'Propose a charge' });
  await charge.getByRole('combobox', { name: 'Kind' }).click();
  await page.getByRole('option', { name: 'Service' }).click();
  await charge.getByRole('textbox', { name: 'Amount (₹)' }).fill('200');
  await expect(charge.getByRole('status').filter({ hasText: /Needs approval|Will be billed now/ })).toBeVisible({ timeout: 45_000 });
  await charge.getByRole('button', { name: /^(Bill|Propose) charge$/ }).click();
  await expect(charge).toBeHidden({ timeout: 45_000 });
  await expect(money.getByRole('status').filter({ hasText: /Charge billed|Charge sent for approval/ })).toBeVisible();
  await expect(money.getByRole('group', { name: /^(Billed|Estimated)/ })).toContainText('Service', { timeout: 45_000 });

  const reference = `4${Date.now().toString().slice(-11)}`;
  const first = await recordOverpayment(page, money, '900', reference);
  await expect(first.getByText(/more than is due/)).toBeVisible({ timeout: 45_000 });
  await first.getByRole('button', { name: 'Record anyway' }).click();
  await expect(first).toBeHidden({ timeout: 45_000 });
  const collected = money.getByRole('group', { name: /^Collected/ });
  await expect(collected).toContainText(reference, { timeout: 45_000 });
  await expect(collected).toContainText('excl. GST');
  await expect(money.getByText(/^Credit ₹.* = Collected/)).toBeVisible();

  const second = await recordOverpayment(page, money, '900', reference);
  await expect(second.getByText(/already recorded on/)).toBeVisible({ timeout: 45_000 });
  await second.getByRole('button', { name: 'Cancel' }).click();
  await expect(collected.getByRole('listitem')).toHaveCount(1);

  await money.getByRole('button', { name: new RegExp(`^Reverse UPI ${reference}`) }).click();
  const reversal = page.getByRole('alertdialog', { name: 'Reverse payment' });
  await expect(reversal).toContainText('back to the balance');
  await expect(reversal.getByRole('button', { name: 'Reverse' })).toHaveAttribute('aria-disabled', 'true');
  await reversal.getByRole('combobox', { name: 'Reason' }).click();
  await page.getByRole('option', { name: 'Wrong amount' }).click();
  await reversal.getByRole('button', { name: 'Reverse' }).click();
  await expect(reversal).toBeHidden({ timeout: 45_000 });
  await expect(collected).toContainText('Reversed', { timeout: 45_000 });
});
