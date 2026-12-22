import { expireInvite } from '../src/database.ts';
import { inviteUrlFor } from '../src/mailpit.ts';
import { inviteMember, signIn, test, expect, uniqueEmail } from '../src/fixtures.ts';
import type { Actor, Workspace } from '../src/fixtures.ts';

async function memberRow(owner: Actor, email: string) {
  await owner.page.goto('/settings/team');
  return owner.page.getByRole('row').filter({ hasText: email });
}

test('WST-011: the link opened as another email is refused; opened as the invited email it needs the Terms and makes a technician', async ({ workspace, actor }) => {
  const { owner, orgName } = await workspace();
  const sana = await actor(uniqueEmail('sana'));
  await inviteMember(owner.page, sana.email, 'technician');
  const link = await inviteUrlFor(sana.email);

  const ravi = await actor(uniqueEmail('ravi'));
  await ravi.page.goto('/sign-in');
  await signIn(ravi.page, ravi.email);
  await ravi.page.goto(link);
  await ravi.page.getByRole('checkbox', { name: /I accept the Terms of Service/ }).check();
  await ravi.page.getByRole('button', { name: `Join ${orgName}` }).click();
  await expect(ravi.page.getByRole('alert').filter({ hasText: 'This invite was sent to a different email address.' })).toBeVisible();
  await expect(ravi.page.getByRole('button', { name: 'Sign in with that email' })).toBeVisible();

  await sana.page.goto(link);
  await sana.page.getByRole('link', { name: 'Sign in to join' }).click();
  await signIn(sana.page, sana.email);
  const join = sana.page.getByRole('button', { name: `Join ${orgName}` });
  await expect(join).toHaveAttribute('aria-disabled', 'true');
  await expect(join).toHaveAccessibleDescription('Tick the box to accept the Terms.');
  await sana.page.getByRole('checkbox', { name: /I accept the Terms of Service/ }).check();
  await join.click();
  await expect(sana.page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();

  const row = await memberRow(owner, sana.email);
  await expect(row).toContainText('Technician', { timeout: 45_000 });
});

async function expectNeutralInvalidPage(actor: Actor, link: string, workspace: Workspace): Promise<void> {
  const preview = actor.page.waitForResponse((response) => response.url().includes('/account/invites/'));
  await actor.page.goto(link);
  await expect(actor.page.getByRole('heading', { level: 1, name: 'Invite not available' })).toBeVisible();
  await expect(actor.page.getByRole('paragraph').filter({ hasText: 'This invite is no longer valid. Ask your admin for a new one.' })).toBeVisible();
  expect(await (await preview).json()).toEqual({ valid: false });
  const html = await actor.page.content();
  expect(html).not.toContain(workspace.orgName);
}

test('WST-012: an expired, a revoked and a used invite link all show the same neutral page with no organization name', async ({ workspace, actor, joinWorkspace }) => {
  const space = await workspace();
  const { owner } = space;

  const expired = uniqueEmail('expired');
  await inviteMember(owner.page, expired, 'warehouse');
  const expiredLink = await inviteUrlFor(expired);
  await expireInvite(expired);
  await expectNeutralInvalidPage(await actor(), expiredLink, space);

  const revoked = uniqueEmail('revoked');
  await inviteMember(owner.page, revoked, 'warehouse');
  const revokedLink = await inviteUrlFor(revoked);
  await owner.page.goto('/settings/team');
  await owner.page.getByRole('button', { name: `Revoke invite to ${revoked}` }).click({ timeout: 45_000 });
  await expect(owner.page.getByRole('status').filter({ hasText: `Invite to ${revoked} revoked` })).toBeVisible();
  await expectNeutralInvalidPage(await actor(), revokedLink, space);

  const used = await joinWorkspace(space, 'warehouse', 'used');
  await expectNeutralInvalidPage(await actor(), await inviteUrlFor(used.email), space);
});
