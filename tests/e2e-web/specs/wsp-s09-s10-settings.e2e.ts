import { expect, test } from '../src/fixtures.ts';

test('WSP-020, WSP-021, WSP-023, WSP-025: the owner changes timezone and hours, saves an approval policy, and a reload shows them; a warehouse member gets the 403 page', async ({ workspace, joinWorkspace }) => {
  const space = await workspace();
  const page = space.owner.page;

  await page.goto('/settings/general');
  await expect(page.getByRole('heading', { level: 1, name: 'General and hours' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: /Organization name/ })).toHaveValue(space.orgName, { timeout: 45_000 });
  await expect(page.getByRole('combobox', { name: 'Timezone' })).toHaveText('Asia/Kolkata');

  await page.getByRole('combobox', { name: 'Timezone' }).click();
  await page.getByRole('option', { name: 'Asia/Dubai' }).click();
  await page.getByRole('checkbox', { name: 'Open on Monday' }).click();
  await page.getByLabel('Monday opens at').fill('08:30');
  await page.getByLabel('Monday closes at').fill('19:15');
  await page.getByRole('button', { name: 'Save changes' }).click();
  const confirm = page.getByRole('alertdialog', { name: 'Change timezone?' });
  await expect(confirm).toContainText('Change timezone to Asia/Dubai?');
  await confirm.getByRole('button', { name: 'Change timezone and save' }).click();
  await expect(page.getByText('Settings saved')).toBeVisible({ timeout: 45_000 });

  await page.goto('/settings/approvals');
  await expect(page.getByRole('heading', { level: 1, name: 'Approvals' })).toBeVisible();
  await expect(page.getByText(/^Version 1 · /)).toBeVisible({ timeout: 45_000 });
  await page.getByRole('checkbox', { name: 'Needs a second approver: Extension' }).click();
  // On by default since RF-OQ-04 (PR #40), so only its threshold changes here.
  await expect(page.getByRole('checkbox', { name: 'Needs a second approver: Charges and fees' })).toBeChecked();
  await page.getByRole('textbox', { name: /^Charges and fees/ }).fill('750.50');
  await page.getByRole('button', { name: 'Save policy' }).click();
  await expect(page.getByText('Approval policy saved as version 2')).toBeVisible({ timeout: 45_000 });

  await page.reload();
  await expect(page.getByText(/^Version 2 · /)).toBeVisible({ timeout: 45_000 });
  await expect(page.getByRole('checkbox', { name: 'Needs a second approver: Extension' })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Needs a second approver: Charges and fees' })).toBeChecked();
  await expect(page.getByRole('textbox', { name: /^Charges and fees/ })).toHaveValue('750.50');
  await expect(page.getByRole('checkbox', { name: 'Separation of duties: always on, cannot be changed' })).toBeDisabled();

  await page.goto('/settings/general');
  await expect(page.getByRole('combobox', { name: 'Timezone' })).toHaveText('Asia/Dubai', { timeout: 45_000 });
  await expect(page.getByLabel('Monday opens at')).toHaveValue('08:30');
  await expect(page.getByLabel('Monday closes at')).toHaveValue('19:15');
  await expect(page.getByRole('checkbox', { name: 'Open on Sunday' })).not.toBeChecked();

  const warehouse = await joinWorkspace(space, 'warehouse', 'wh');
  for (const path of ['/settings/general', '/settings/approvals']) {
    await warehouse.page.goto(path);
    await expect(warehouse.page.getByRole('heading', { level: 1, name: "You don't have access to this page." })).toBeVisible();
    await expect(warehouse.page.getByRole('button', { name: /Save/ })).toHaveCount(0);
  }
});
