import { expect, test } from '../src/fixtures.ts';

test('WST-037: the owner sees the whole Team page; operations sees the list read-only; warehouse and technician see neither Settings nor Team', async ({ workspace, joinWorkspace }) => {
  const space = await workspace();
  const operations = await joinWorkspace(space, 'operations', 'ops');
  const warehouse = await joinWorkspace(space, 'warehouse', 'wh');
  const technician = await joinWorkspace(space, 'technician', 'tech');

  await space.owner.page.goto('/settings/team');
  await expect(space.owner.page.getByRole('button', { name: 'Invite member' })).toBeVisible();
  await expect(space.owner.page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Settings' })).toBeVisible();
  const ownerTable = space.owner.page.getByRole('table', { name: 'Team members' });
  await expect(ownerTable.getByRole('row').filter({ hasText: operations.email }).getByRole('link')).toBeVisible({ timeout: 45_000 });

  await operations.page.goto('/settings/team');
  const opsTable = operations.page.getByRole('table', { name: 'Team members' });
  await expect(opsTable).toBeVisible();
  await expect(opsTable.getByRole('row')).not.toHaveCount(1, { timeout: 45_000 });
  await expect(opsTable.getByRole('link')).toHaveCount(0);
  await expect(operations.page.getByRole('button', { name: 'Invite member' })).toHaveCount(0);
  await expect(operations.page.getByRole('heading', { name: /Pending invites/ })).toHaveCount(0);

  for (const member of [warehouse, technician]) {
    await member.page.goto('/settings/team');
    await expect(member.page.getByRole('heading', { level: 1, name: "You don't have access to this page." })).toBeVisible();
    await expect(member.page.getByRole('table')).toHaveCount(0);
    await expect(member.page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Settings' })).toHaveCount(0);
  }
});
