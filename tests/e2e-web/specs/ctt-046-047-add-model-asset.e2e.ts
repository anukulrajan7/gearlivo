import { expect, test } from '../src/fixtures.ts';

test('CTT-046/047: add model, add asset, the list shows it, the detail shows state and history; a repeated serial warns but saves', async ({ workspace }) => {
  const space = await workspace();
  const { page } = space.owner;
  const serial = `E2E-${Date.now().toString(36).toUpperCase()}`;

  await page.goto('/assets');
  await expect(page.getByRole('heading', { level: 1, name: 'Assets' })).toBeVisible();
  await expect(page.getByText('No assets yet')).toBeVisible({ timeout: 45_000 });

  await page.goto('/assets/models/new');
  await page.getByRole('textbox', { name: /Make/ }).fill('Dell');
  await page.getByRole('textbox', { name: /Model name/ }).fill('Latitude 5440');
  await page.getByRole('combobox', { name: /Category/ }).click();
  await page.getByRole('option', { name: 'Laptop' }).click();
  await page.getByRole('button', { name: 'Save model' }).click();
  await expect(page).toHaveURL(/\/assets\/models\/[0-9a-f-]{36}$/, { timeout: 45_000 });
  await expect(page.getByRole('heading', { level: 1, name: 'Edit model' })).toBeVisible();

  await page.goto('/assets/new');
  await page.getByRole('combobox', { name: /Model/ }).click();
  await page.getByRole('option', { name: /Latitude 5440/ }).click();
  await page.getByRole('textbox', { name: /Serial number/ }).fill(serial);
  await page.getByRole('button', { name: 'Save asset' }).click();
  await expect(page).toHaveURL(/\/assets\/[0-9a-f-]{36}$/, { timeout: 45_000 });
  const detailUrl = page.url();
  await expect(page.getByRole('heading', { level: 1, name: 'Dell Latitude 5440' })).toBeVisible();
  const header = page.locator('[data-record-header]');
  await expect(header).toContainText('Available');
  await expect(page.locator('[data-action-timeline]')).toContainText('Added to the fleet', { timeout: 45_000 });

  await page.goto('/assets');
  const table = page.getByRole('table', { name: 'Assets' });
  await expect(table.getByRole('row').filter({ hasText: 'Latitude 5440' })).toContainText(serial, { timeout: 45_000 });
  await expect(table.getByRole('row').filter({ hasText: 'Latitude 5440' })).toContainText('Available');
  await page.getByRole('searchbox', { name: 'Search ID, serial or model' }).fill(serial.slice(-4));
  await expect(table.getByRole('row').filter({ hasText: serial })).toHaveCount(1);
  await table.getByRole('link', { name: /^GL-/ }).click();
  await expect(page).toHaveURL(detailUrl);

  await page.goto('/assets/new');
  await page.getByRole('combobox', { name: /Model/ }).click();
  await page.getByRole('option', { name: /Latitude 5440/ }).click();
  await page.getByRole('textbox', { name: /Serial number/ }).fill(serial.toLowerCase());
  await expect(page.locator('[data-serial-hint]')).toContainText('already has this serial', { timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'Save asset' })).not.toHaveAttribute('aria-disabled', 'true');
});
