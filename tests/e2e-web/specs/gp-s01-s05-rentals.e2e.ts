import { seedCustomer } from '../src/database.ts';
import { addAsset, addModel, expect, test } from '../src/fixtures.ts';

test('GP-S01, GP-S02, GP-S03, GP-S05, RF-063: set a rate, create a rental, reserve it, see it in the list, cancel it with approval', async ({ workspace }) => {
  test.setTimeout(240_000);
  const space = await workspace();
  const { page } = space.owner;
  await addModel(page, 'Dell', 'Latitude 5440');
  await addAsset(page, 'Latitude 5440', `E2E-${Date.now().toString(36).toUpperCase()}`);
  await seedCustomer(space.orgName, 'Sharma Traders', 'Asha Verma');

  await page.goto('/settings/approvals');
  await expect(page.getByText(/^Version 1 · /)).toBeVisible({ timeout: 45_000 });
  await page.getByRole('checkbox', { name: 'Needs a second approver: Cancel after reserve' }).click();
  await page.getByRole('button', { name: 'Save policy' }).click();
  await expect(page.getByText('Approval policy saved as version 2')).toBeVisible({ timeout: 45_000 });

  await page.goto('/settings/rates');
  await expect(page.getByRole('heading', { level: 1, name: 'Rates and deposits' })).toBeVisible();
  await page.getByRole('button', { name: 'Add rate' }).click();
  const rate = page.getByRole('dialog');
  await rate.getByRole('combobox', { name: /Model/ }).click();
  await page.getByRole('option', { name: /Latitude 5440/ }).click();
  await rate.getByRole('textbox', { name: /Rate/ }).fill('500');
  await rate.getByRole('textbox', { name: /Expected deposit/ }).fill('5000');
  await rate.getByRole('button', { name: 'Save rate' }).click();
  await expect(page.getByText('Rate saved')).toBeVisible({ timeout: 45_000 });
  await expect(page.getByRole('table', { name: 'Rates and deposits' }).getByRole('row').filter({ hasText: 'Latitude 5440' })).toContainText('₹500.00');

  await page.goto('/rentals/new');
  await page.getByRole('combobox', { name: /Customer/ }).click();
  await page.getByRole('option', { name: 'Sharma Traders' }).click();
  await page.getByRole('combobox', { name: /Who receives/ }).click();
  await page.getByRole('option', { name: 'Asha Verma' }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('combobox', { name: /Laptop model/ }).click();
  await page.getByRole('option', { name: /Latitude 5440/ }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  const start = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
  const end = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
  await page.getByLabel('Start date').fill(start);
  await page.getByLabel('End date').fill(end);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Price' })).toContainText('₹', { timeout: 45_000 });
  await page.getByRole('button', { name: /^Reserve for/ }).click();
  await expect(page).toHaveURL(/\/rentals\/[0-9a-f-]{36}$/, { timeout: 45_000 });
  await expect(page.getByRole('heading', { level: 1, name: /^R-/ })).toBeVisible();

  await page.goto('/rentals');
  await expect(page.getByRole('link', { name: /Sharma Traders|^R-/ }).first()).toBeVisible({ timeout: 45_000 });
  await page.getByRole('link', { name: /Sharma Traders|^R-/ }).first().click();
  await expect(page.locator('[data-record-header]')).toContainText('Reserved', { timeout: 45_000 });

  await page.getByRole('button', { name: 'Cancel rental' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: /Cancel rental/ }).click();
  await expect(page.locator('[data-cancel]')).toContainText('approval', { timeout: 45_000 });
  await page.getByRole('button', { name: 'Approve cancellation' }).click();
  const solo = page.getByRole('dialog');
  await solo.getByRole('textbox', { name: /Reason/ }).fill('Customer postponed the project');
  await solo.getByRole('checkbox').check();
  await solo.getByRole('button', { name: /Approve/ }).click();
  await expect(page.locator('[data-record-header]')).toContainText('Cancelled', { timeout: 45_000 });
});
