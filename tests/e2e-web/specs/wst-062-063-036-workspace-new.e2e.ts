import { inviteMember, signIn, test, expect, uniqueEmail } from '../src/fixtures.ts';

test('WST-062: a first sign-in with no membership and no invite lands on /workspace/new with the create form and no invite cards', async ({ actor }) => {
  const { page, email } = await actor();
  await page.goto('/sign-in');
  await signIn(page, email);
  await expect(page).toHaveURL(/\/workspace\/new$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Create your workspace' })).toBeVisible();
  await expect(page.getByRole('region', { name: "You've been invited" })).toHaveCount(0);
});

test('WST-036: with no membership only the create form shows, with the invite helper holding the email; the office pages send the user back to it', async ({ actor }) => {
  const { page, email } = await actor();
  await page.goto('/sign-in');
  await signIn(page, email);
  await expect(page.getByRole('paragraph').filter({ hasText: `Waiting for an invite? Ask your admin to invite ${email}.` })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Primary' })).toHaveCount(0);
  await page.goto('/settings/team');
  await expect(page).toHaveURL(/\/workspace\/new$/);
  await page.goto('/');
  await expect(page).toHaveURL(/\/workspace\/new$/);
});

test('WST-063: only the invite sent to the verified email is listed, as a card with no link; invites for other emails never show', async ({ workspace, actor }) => {
  const own = await workspace();
  const other = await workspace();
  const invitee = await actor(uniqueEmail('sana'));
  await inviteMember(own.owner.page, invitee.email, 'warehouse');
  await inviteMember(other.owner.page, uniqueEmail('someone-else'), 'warehouse');

  await invitee.page.goto('/sign-in');
  await signIn(invitee.page, invitee.email);
  const cards = invitee.page.getByRole('region', { name: "You've been invited" });
  await expect(cards).toBeVisible();
  await expect(cards).toContainText(own.orgName);
  await expect(cards).toContainText('invited you to');
  await expect(cards).toContainText('Open the invite link in your email to join.');
  await expect(cards.getByRole('link')).toHaveCount(0);
  await expect(invitee.page.getByRole('main')).not.toContainText(other.orgName);
});
