import type { Page } from '@playwright/test';
import { seedCustomer } from './database.ts';
import { addAsset, addModel, expect } from './fixtures.ts';

// A model, a unit, a seeded customer, a rate, then a reserved rental made through the pages. Ends on the rental's page.
export async function reserveRental(page: Page, orgName: string): Promise<void> {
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
