import { countSignInEmails, nextSignInEmail } from '../src/mailpit.ts';
import { expect, test } from '../src/fixtures.ts';

test('WST-074: the code cells appear on the same page with the email and Change; a wrong code is refused; the right code signs in', async ({ actor }) => {
  const { page, email } = await actor();
  await page.goto('/sign-in');
  const seen = await countSignInEmails(email);
  await page.getByRole('textbox', { name: /Work email/ }).fill(email);
  await page.getByRole('button', { name: 'Send code' }).click();

  const cells = page.getByRole('textbox', { name: 'Enter your code' });
  await expect(cells).toBeVisible();
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page.getByRole('paragraph').filter({ hasText: `Sent to ${email}` })).toBeVisible();

  await page.getByRole('button', { name: 'Change' }).click();
  await expect(page.getByRole('textbox', { name: /Work email/ })).toBeVisible();
  await expect(cells).toBeHidden();

  await page.getByRole('button', { name: 'Send code' }).click();
  const { code } = await nextSignInEmail(email, seen + 1);
  await cells.pressSequentially(code === '111111' ? '222222' : '111111');
  await expect(page.getByRole('alert').filter({ hasText: "That code didn't work." })).toBeVisible();
  await expect(page).toHaveURL(/\/sign-in$/);

  await cells.pressSequentially(code);
  await expect(page.getByRole('heading', { level: 1, name: 'Create your workspace' })).toBeVisible();
});

test('WST-074: opening the magic link from the email signs in as well', async ({ actor }) => {
  const asker = await actor();
  await asker.page.goto('/sign-in');
  await asker.page.getByRole('textbox', { name: /Work email/ }).fill(asker.email);
  await asker.page.getByRole('button', { name: 'Send code' }).click();
  const { link } = await nextSignInEmail(asker.email);

  const opener = await actor();
  await opener.page.goto(link);
  await expect(opener.page.getByRole('heading', { level: 1, name: 'Create your workspace' })).toBeVisible();
});
