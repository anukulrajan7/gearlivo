import { expect, test } from '../src/fixtures.ts';

test('WST-034: removing a member and demoting an owner each ask first with the consequence text; the last owner cannot be removed', async ({ workspace, joinWorkspace }) => {
  const space = await workspace();
  const { page } = space.owner;
  const warehouse = await joinWorkspace(space, 'warehouse', 'wh');
  const second = await joinWorkspace(space, 'owner', 'owner2');

  await page.goto('/settings/team');
  const table = page.getByRole('table', { name: 'Team members' });
  await table.getByRole('row').filter({ hasText: warehouse.email }).getByRole('link').click({ timeout: 45_000 });
  await expect(page).toHaveURL(/\/settings\/team\/[0-9a-f-]{36}$/);
  await page.getByRole('button', { name: 'Remove from team' }).click();
  const removeDialog = page.getByRole('alertdialog', { name: 'Remove from team' });
  await expect(removeDialog).toContainText(`They'll be signed out of ${space.orgName} on all devices right away. Their past work stays in history.`);
  await removeDialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(removeDialog).toBeHidden();
  await expect(page).toHaveURL(/\/settings\/team\/[0-9a-f-]{36}$/);
  await page.getByRole('button', { name: 'Remove from team' }).click();
  await page.getByRole('alertdialog', { name: 'Remove from team' }).getByRole('button', { name: 'Remove from team' }).click();
  await expect(page).toHaveURL(/\/settings\/team$/);
  await expect(table.getByRole('row').filter({ hasText: warehouse.email })).toHaveCount(0, { timeout: 45_000 });

  await table.getByRole('row').filter({ hasText: second.email }).getByRole('link').click();
  await page.getByRole('combobox', { name: 'Role' }).click();
  await page.getByRole('option', { name: 'Operations' }).click();
  await page.getByRole('button', { name: 'Save role' }).click();
  const demoteDialog = page.getByRole('alertdialog', { name: 'Change owner role?' });
  await expect(demoteDialog).toContainText(`They lose access to money, settings and team in ${space.orgName} from their next request.`);
  await demoteDialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Changes saved' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Save role' }).click();
  await page.getByRole('alertdialog', { name: 'Change owner role?' }).getByRole('button', { name: 'Save role' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Changes saved' })).toBeVisible();

  await page.goto('/settings/team');
  await expect(table.getByRole('row').filter({ hasText: second.email })).toContainText('Operations', { timeout: 45_000 });

  await table.getByRole('row').filter({ hasText: space.owner.email }).getByRole('link').click();
  const remove = page.getByRole('button', { name: 'Remove from team' });
  await expect(remove).toHaveAttribute('aria-disabled', 'true', { timeout: 45_000 });
  await expect(remove).toHaveAccessibleDescription(`${space.orgName} needs at least one owner. Make someone else owner first.`);
});
