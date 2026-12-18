import { randomBytes } from 'node:crypto';
import { acknowledgementOf, readyForAcknowledgement, seedReservedRental, staffApi } from '../src/handover-world.ts';
import { expect, test } from '../src/fixtures.ts';
import type { ChildProcess } from 'node:child_process';
import { linkCodeIn, linkUrlIn, waitForEmailMatch } from '../src/mailpit.ts';
import { startWorker } from '../src/stack.ts';

let worker: ChildProcess | undefined;

test.beforeAll(async () => {
  worker = await startWorker();
});

test.afterAll(() => {
  worker?.kill('SIGTERM');
});

// S2-T19: the recipient's side of a handover, on the real stack (API, worker, Mailpit, Vite). Staff get the handover to the link step through the API,
// the recipient opens the emailed link in a browser with no session, passes the code step, and acknowledges. Controls are found by role.
test('GP-S10, LNK-S02, LNK-S04, LNK-035, LNK-055, SHL-035, SHL-038: a recipient opens the emailed link, enters the emailed code, and acknowledges receipt', async ({ workspace, actor }) => {
  const { owner, orgName } = await workspace();
  const staff = await staffApi(owner.context);
  const recipientEmail = `priya-${randomBytes(4).toString('hex')}@e2e.gearlivo.test`;
  const rental = await seedReservedRental(staff, recipientEmail);
  await readyForAcknowledgement(staff, rental);

  await staff.send('link.issue', { purpose: 'handover_ack', target: { rental_line_id: rental.lineId }, requires_otp: true, email_it: true });
  const url = await waitForEmailMatch(recipientEmail, linkUrlIn);
  expect(url).toMatch(/\/l\/[\w-]{43}$/);

  const recipient = await actor(recipientEmail);
  const page = recipient.page;
  const staffCalls: string[] = [];
  page.on('request', (request) => {
    const target = request.url();
    if (target.includes('/v1/') || target.includes('/auth/') || target.includes(':18080')) staffCalls.push(target);
  });
  await page.goto(url);

  const codeCells = page.getByRole('textbox', { name: 'Enter your code' });
  await expect(page.getByRole('heading', { level: 1, name: 'Receipt of your device' })).toBeVisible({ timeout: 30_000 });
  await expect(page).toHaveURL(/\/l$/);
  await expect(page.getByRole('navigation', { name: 'Language' })).toBeVisible();
  await expect(page.getByRole('link')).toHaveCount(0);
  await expect(page.getByText('Dell Latitude')).toHaveCount(0);

  const code = await waitForEmailMatch(recipientEmail, linkCodeIn);
  await codeCells.pressSequentially(code);

  await expect(page.getByRole('heading', { level: 2, name: 'Confirm you received this device' })).toBeVisible();
  await expect(page.getByText('Dell Latitude')).toBeVisible();
  await expect(page.getByText(`Serial …${rental.serial.slice(-4).replaceAll('-', '')}`)).toBeVisible();
  await expect(page.getByText('Included: Charger')).toBeVisible();
  await expect(page.getByText('Terms version platform-terms-test')).toBeVisible();

  await page.getByRole('button', { name: 'हिन्दी' }).click();
  await expect(page.getByRole('button', { name: 'मुझे यह मिल गया' })).toBeVisible();
  await page.getByRole('button', { name: 'English' }).click();

  await page.getByRole('textbox', { name: 'Your full name' }).fill('Priya Sharma');
  await expect(page.getByRole('button', { name: 'I received this' })).toBeDisabled();
  await page.getByRole('checkbox', { name: 'I accept the terms (version platform-terms-test)' }).check();
  await page.getByRole('button', { name: 'I received this' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Thank you. Your receipt is recorded.' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Done' })).toBeVisible();

  expect(staffCalls).toEqual([]);
  expect(await page.context().cookies()).toEqual([]);
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);

  const recorded = await acknowledgementOf(rental.lineId);
  expect(recorded).toEqual({ method: 'link_ack', signerName: 'Priya Sharma', termsAccepted: true, lineStatus: 'out', actionState: 'completed' });

  const spent = await actor(recipientEmail);
  await spent.page.goto(url);
  await expect(spent.page.getByRole('heading', { level: 1, name: 'This link isn\'t working' })).toBeVisible();
  await expect(spent.page.getByText(orgName)).toHaveCount(0);
});
