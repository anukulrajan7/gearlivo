import path from 'node:path';
import { TERMS_V1 } from '@gearlivo/domain';
import { fileURLToPath } from 'node:url';
import { seedCounterRental, seedReturnAction } from '../src/database.ts';
import { expect, test } from '../src/fixtures.ts';

const photo = path.join(path.dirname(fileURLToPath(import.meta.url)), '../fixtures/photo.png');

test('the counter golden path: handover (scan, accessories, photo, signature, acknowledge), return, inspection, mark ready (GP-S12, GP-S14, GP-S09, GP-010, GP-012, GP-013, GP-016, GP-022, GP-027, EVD-031)', async ({ workspace }) => {
  const { owner, orgName } = await workspace();
  const page = owner.page;
  const rental = await seedCounterRental(orgName, owner.email);

  await page.goto(`/actions/${rental.actionId}/handover`);
  await expect(page.getByRole('heading', { level: 1, name: 'Hand over to Northwind Tech' })).toBeVisible({ timeout: 60_000 });

  await page.getByRole('textbox', { name: 'Serial' }).fill('WRONG-1');
  await page.getByRole('button', { name: 'Add' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Wrong unit' })).toBeVisible();

  await page.getByRole('textbox', { name: 'Serial' }).fill(rental.serial);
  await page.getByRole('button', { name: 'Add' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: rental.businessId })).toContainText('Scanned');
  await page.getByRole('radio', { name: 'Packed' }).check();
  await page.getByRole('button', { name: 'Next: photos and signature' }).click();

  const region = page.getByRole('region', { name: `Photos for ${rental.businessId}` });
  await expect(region.getByRole('status').first()).toContainText('0 of 1 photos stored');
  await region.getByLabel('Choose photo files').setInputFiles(photo);
  await expect(region.getByRole('status').first()).toContainText('1 of 1 photos stored', { timeout: 90_000 });

  await expect(page.getByText(`Terms version ${TERMS_V1.version}`)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Read the terms' })).toBeVisible();
  await page.getByRole('radio', { name: 'Type full name instead' }).check();
  await page.getByRole('textbox', { name: /Full name/ }).fill('Riya Sharma');
  await page.getByRole('checkbox', { name: 'I confirm this is my signature' }).check();
  await page.getByRole('button', { name: /Complete 1 handover/ }).click();
  await expect(page.getByText('1 handed over · 0 not accepted')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('The contract is being prepared.').or(page.getByRole('link', { name: /Download/ }))).toBeVisible();

  const returnAction = await seedReturnAction(rental);
  await page.goto(`/actions/${returnAction}/return`);
  await expect(page.getByRole('heading', { level: 1, name: /Receive return from Northwind Tech/ })).toBeVisible({ timeout: 60_000 });
  await page.getByRole('textbox', { name: 'Serial' }).fill(rental.serial);
  await page.getByRole('button', { name: 'Add' }).click();
  await page.getByRole('radio', { name: 'Came back' }).check();
  await page.getByRole('button', { name: 'Receive 1 laptop' }).click();
  await expect(page.getByText('1 of 1 received. 0 still out.')).toBeVisible();
  await page.getByRole('link', { name: 'Inspect now' }).click();

  await expect(page.getByRole('heading', { level: 1, name: `Inspect: ${rental.businessId}` })).toBeVisible({ timeout: 30_000 });
  for (const pass of await page.getByRole('radio', { name: 'Pass' }).all()) await pass.check();
  await page.getByRole('radio', { name: /^Grade A/ }).check();
  await page.getByRole('button', { name: 'Save inspection' }).click();
  await expect(page.getByText('Inspection saved.')).toBeVisible();
  await page.getByRole('button', { name: 'Mark ready' }).click();
  await expect(page.getByText(`${rental.businessId} is available`)).toBeVisible({ timeout: 30_000 });
});
