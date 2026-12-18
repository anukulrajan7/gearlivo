import { verificationCodeFor } from '../src/database.ts';
import { expect, test, uniqueEmail } from '../src/fixtures.ts';
import type { Page } from '@playwright/test';

async function enterCode(page: Page, dialogName: string, email: string): Promise<void> {
  const dialog = page.getByRole('dialog', { name: dialogName });
  await expect(dialog).toBeVisible({ timeout: 45_000 });
  const code = await verificationCodeFor(email);
  await dialog.getByRole('textbox', { name: 'Enter your code' }).pressSequentially(code);
  await expect(dialog).toBeHidden({ timeout: 30_000 });
}

test('CUR-S03, CUR-S05, CUR-S07: create a customer, verify its contact, add a recipient and verify the recipient on the real stack', async ({ workspace }) => {
  const space = await workspace();
  const { page } = space.owner;
  const stamp = Date.now().toString(36);
  const legalName = `Zenith ${stamp} Pvt Ltd`;
  const billingEmail = uniqueEmail('billing');
  const recipientEmail = uniqueEmail('recipient');

  await page.goto('/customers');
  await expect(page.getByRole('heading', { level: 1, name: 'Customers' })).toBeVisible();
  await expect(page.getByText('No customers yet. Add the first business you rent to.')).toBeVisible({ timeout: 45_000 });

  await page.getByRole('link', { name: 'New customer' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'New customer' })).toBeVisible();
  await page.getByRole('textbox', { name: /Legal name/ }).fill(legalName);
  await page.getByRole('textbox', { name: /^Name/ }).fill('Asha Rao');
  await page.getByRole('textbox', { name: /^Email/ }).fill(billingEmail);
  await page.getByRole('button', { name: 'Save customer' }).click();

  await expect(page).toHaveURL(/\/customers\/[0-9a-f-]{36}\?verify=1$/, { timeout: 45_000 });
  await expect(page.getByRole('heading', { level: 1, name: legalName })).toBeVisible({ timeout: 45_000 });
  await expect(page.getByText('No verified contact. Notices are not being sent.')).toBeVisible();
  await enterCode(page, 'Verify new email', billingEmail);
  await expect(page.getByText('No verified contact. Notices are not being sent.')).toBeHidden({ timeout: 45_000 });
  const contact = page.getByRole('heading', { name: 'Billing contact' }).locator('xpath=ancestor::section[1]');
  await expect(contact).toContainText('Asha Rao', { timeout: 45_000 });
  await expect(contact).toContainText('Verified');

  await page.getByRole('button', { name: 'Add recipient' }).click();
  const recipientDialog = page.getByRole('dialog', { name: 'New recipient' });
  await recipientDialog.getByRole('textbox', { name: /^Name/ }).fill('Dev Patel');
  await recipientDialog.getByRole('textbox', { name: /^Email/ }).fill(recipientEmail);
  await recipientDialog.getByRole('button', { name: 'Save recipient' }).click();
  await enterCode(page, 'Verify new email', recipientEmail);

  const recipients = page.getByRole('table', { name: 'Recipients' });
  await expect(recipients.getByRole('link', { name: 'Dev Patel' })).toBeVisible({ timeout: 45_000 });
  await recipients.getByRole('link', { name: 'Dev Patel' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Dev Patel' })).toBeVisible();
  await expect(page.locator('[data-record-header]')).toContainText('Active');
  await expect(page.getByRole('heading', { name: 'Contact' }).locator('xpath=ancestor::section[1]')).toContainText('Verified', { timeout: 45_000 });

  await page.goto('/customers');
  const table = page.getByRole('table', { name: 'Customers' });
  await expect(table.getByRole('row').filter({ hasText: legalName })).toContainText('Verified', { timeout: 45_000 });
  await page.getByRole('searchbox', { name: 'Search name, GSTIN or person' }).fill('dev patel');
  await expect(table.getByRole('row').filter({ hasText: legalName })).toHaveCount(1);
});
