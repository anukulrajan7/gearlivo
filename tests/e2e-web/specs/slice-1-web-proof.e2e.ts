import type { Page } from '@playwright/test';
import { inviteUrlFor } from '../src/database.ts';
import { acceptInvite, addAsset, addModel, expect, inviteMember, test, uniqueEmail } from '../src/fixtures.ts';

// Counts every file under the origin's private file system (OPFS), where the local database lives (CMD-029).
function opfsFileCount(page: Page): Promise<number> {
  return page.evaluate(async () => {
    async function count(directory: FileSystemDirectoryHandle): Promise<number> {
      let files = 0;
      for await (const [, entry] of directory.entries()) {
        files += entry.kind === 'file' ? 1 : await count(entry);
      }
      return files;
    }
    return count(await navigator.storage.getDirectory());
  });
}

test('slice 1 on web: sign in, workspace, model, asset, invite, accept, change role, remove, sign out wipes the local database (WST-074, WST-062, WST-011, WST-034, CTT-046, SHL-032, CMD-029, CMT-029, WSP-015, CMD-028)', async ({ workspace, actor }) => {
  const { owner, orgName } = await workspace();
  const page = owner.page;
  await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();

  await addModel(page, 'Dell', 'Latitude 5440');
  const serial = `PROOF-${Date.now().toString(36).toUpperCase()}`;
  const detailUrl = await addAsset(page, 'Latitude 5440', serial);
  await expect(page.getByRole('heading', { level: 1, name: 'Dell Latitude 5440' })).toBeVisible();
  await expect(page.locator('[data-record-header]')).toContainText('Available');
  await expect(page.locator('[data-action-timeline]')).toContainText('Added to the fleet', { timeout: 45_000 });

  await page.goto('/assets');
  const assets = page.getByRole('table', { name: 'Assets' });
  const assetRow = assets.getByRole('row').filter({ hasText: serial });
  await expect(assetRow).toContainText('Available', { timeout: 45_000 });
  await assetRow.getByRole('link', { name: /^GL-/ }).click();
  await expect(page).toHaveURL(detailUrl);

  const member = await actor(uniqueEmail('warehouse'));
  await inviteMember(page, member.email, 'warehouse');
  await acceptInvite(member.page, member.email, await inviteUrlFor(member.email), orgName);

  // CMD-028 (web half): a warehouse member has no access to Add asset, and the new role applies from the next page load.
  await member.page.goto('/assets/new');
  await expect(member.page.getByRole('heading', { level: 1, name: "You don't have access to this page." })).toBeVisible();

  await page.goto('/settings/team');
  const team = page.getByRole('table', { name: 'Team members' });
  await team.getByRole('row').filter({ hasText: member.email }).getByRole('link').click({ timeout: 45_000 });
  await expect(page).toHaveURL(/\/settings\/team\/[0-9a-f-]{36}$/);
  const memberUrl = page.url();
  await page.getByRole('combobox', { name: 'Role' }).click();
  await page.getByRole('option', { name: 'Operations' }).click();
  await page.getByRole('button', { name: 'Save role' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Changes saved' })).toBeVisible();

  await member.page.goto('/assets/new');
  await expect(member.page.getByRole('heading', { level: 1, name: 'Add asset' })).toBeVisible({ timeout: 45_000 });

  await page.goto(memberUrl);
  await page.getByRole('button', { name: 'Remove from team' }).click();
  await page.getByRole('alertdialog', { name: 'Remove from team' }).getByRole('button', { name: 'Remove from team' }).click();
  await expect(page).toHaveURL(/\/settings\/team$/);
  await expect(team.getByRole('row').filter({ hasText: member.email })).toHaveCount(0, { timeout: 45_000 });

  // WSP-015, CMD-028: removal ends the member's sessions, so the next page load is sent back to sign-in.
  await member.page.goto('/assets');
  await expect(member.page.getByRole('heading', { level: 1, name: 'Sign in to Gearlivo' })).toBeVisible({ timeout: 45_000 });

  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();
  expect(await opfsFileCount(page), 'positive control: the local database exists before sign-out').toBeGreaterThan(0);
  await page.getByRole('button', { name: /^Account menu for/ }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await page.getByRole('alertdialog', { name: 'Sign out' }).getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/sign-in/);
  await expect.poll(() => opfsFileCount(page)).toBe(0);
});
