import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ChildProcess } from 'node:child_process';
import type { Page } from '@playwright/test';
import { acknowledgementOf, readyForAcknowledgement, rentalLinesOf, staffApi } from '../src/handover-world.ts';
import { expect, test, uniqueEmail } from '../src/fixtures.ts';
import { countEmailsMatching, linkCodeIn, linkUrlIn, verificationCodeFor, waitForEmailMatch } from '../src/mailpit.ts';
import { startWorker } from '../src/stack.ts';

const photo = path.join(path.dirname(fileURLToPath(import.meta.url)), '../fixtures/photo.png');

let worker: ChildProcess | undefined;

test.beforeAll(async () => {
  worker = await startWorker();
});

test.afterAll(() => {
  worker?.kill('SIGTERM');
});

async function enterCode(page: Page, email: string): Promise<void> {
  const dialog = page.getByRole('dialog', { name: 'Verify new email' });
  await expect(dialog).toBeVisible({ timeout: 45_000 });
  await dialog.getByRole('textbox', { name: 'Enter your code' }).pressSequentially(await verificationCodeFor(email));
  await expect(dialog).toBeHidden({ timeout: 30_000 });
}

async function addUnit(page: Page, serial: string): Promise<void> {
  await page.goto('/assets/new');
  await page.getByRole('combobox', { name: /Model/ }).click();
  await page.getByRole('option', { name: /Latitude 7450/ }).click();
  await page.getByRole('textbox', { name: /Serial number/ }).fill(serial);
  await page.getByRole('button', { name: 'Save asset' }).click();
  await expect(page).toHaveURL(/\/assets\/[0-9a-f-]{36}$/, { timeout: 45_000 });
}

async function proposeAction(page: Page, rentalId: string, type: 'DELIVER' | 'RETURN', unitsToKeep: readonly string[]): Promise<void> {
  await page.goto(`/actions/propose?rentalId=${rentalId}&type=${type}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Propose an action' })).toBeVisible();
  await expect(page.getByRole('checkbox')).toHaveCount(2, { timeout: 45_000 });
  for (const box of await page.getByRole('checkbox').all()) {
    const name = (await box.getAttribute('aria-label')) ?? (await box.evaluate((node) => node.closest('label')?.textContent ?? ''));
    if (unitsToKeep.some((unit) => name.includes(unit))) await box.check();
    else await box.uncheck();
  }
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page).toHaveURL(/\/actions\/[0-9a-f-]{36}$/, { timeout: 60_000 });
}

async function assignToMeAndStart(page: Page): Promise<void> {
  const header = page.locator('[data-record-header]');
  await header.getByRole('button', { name: 'Assign' }).click();
  await page.getByRole('combobox', { name: /Assignee/ }).click();
  await page.getByRole('option').first().click();
  await page.getByLabel(/Due date and time/).fill('2035-01-02T10:00');
  await page.getByRole('dialog').getByRole('button', { name: 'Assign' }).click();
  await expect(header).toContainText('Assigned', { timeout: 45_000 });
  await header.getByRole('button', { name: 'Start' }).click();
  await expect(header).toContainText('In progress', { timeout: 45_000 });
}

// S2-T20: the whole rental golden path on the real stack (API, worker, RustFS, PowerSync, Mailpit, Vite) with one owner session. Only two things are not made by a screen:
// the second unit's DELIVER is driven through the staff API (the web has no button that issues the handover_ack link, GP-S10 is the recipient's side only) and its stored photo row is
// written as the superuser, because the photo is uploaded in the counter UI for the first unit already. Everything else is typed, clicked or uploaded in the pages.
test('GP-001, GP-004, GP-009, GP-021, GP-029, GP-030, GP-062, GP-S01, GP-S02, GP-S03, GP-S05, GP-S10, GP-S11, GP-S12, GP-S14, GP-S09, CUR-S03, CUR-S05, CUR-S07, SA-S05, SA-S06, RF-063, EVD-031: customer, rate, rental, deliver, acknowledge by link, return, inspect, deposit, completed', async ({ workspace, actor }) => {
  test.setTimeout(900_000);
  const space = await workspace();
  const owner = space.owner.page;
  const stamp = Date.now().toString(36).toUpperCase();
  const serialA = `P2A-${stamp}`;
  const serialB = `P2B-${stamp}`;
  const legalName = `Proof ${stamp} Pvt Ltd`;
  const billingEmail = uniqueEmail('billing');
  const recipientEmail = `dev-${randomBytes(4).toString('hex')}@e2e.gearlivo.test`;

  await owner.goto('/assets/models/new');
  await owner.getByRole('textbox', { name: /Make/ }).fill('Dell');
  await owner.getByRole('textbox', { name: /Model name/ }).fill('Latitude 7450');
  await owner.getByRole('combobox', { name: /Category/ }).click();
  await owner.getByRole('option', { name: 'Laptop' }).click();
  await owner.getByRole('button', { name: 'Add accessory' }).click();
  await owner.getByRole('textbox', { name: 'Accessory name' }).fill('Charger');
  await owner.getByRole('button', { name: 'Save model' }).click();
  await expect(owner).toHaveURL(/\/assets\/models\/[0-9a-f-]{36}$/, { timeout: 45_000 });
  await addUnit(owner, serialA);
  await addUnit(owner, serialB);

  await owner.goto('/customers/new');
  await owner.getByRole('textbox', { name: /Legal name/ }).fill(legalName);
  await owner.getByRole('textbox', { name: /^Name/ }).fill('Asha Rao');
  await owner.getByRole('textbox', { name: /^Email/ }).fill(billingEmail);
  await owner.getByRole('button', { name: 'Save customer' }).click();
  await expect(owner).toHaveURL(/\/customers\/[0-9a-f-]{36}\?verify=1$/, { timeout: 45_000 });
  await enterCode(owner, billingEmail);
  await expect(owner.getByRole('heading', { level: 1, name: legalName })).toBeVisible({ timeout: 45_000 });
  await owner.getByRole('button', { name: 'Add recipient' }).click();
  const recipientDialog = owner.getByRole('dialog', { name: 'New recipient' });
  await recipientDialog.getByRole('textbox', { name: /^Name/ }).fill('Dev Patel');
  await recipientDialog.getByRole('textbox', { name: /^Email/ }).fill(recipientEmail);
  await recipientDialog.getByRole('button', { name: 'Save recipient' }).click();
  await enterCode(owner, recipientEmail);
  await expect(owner.getByRole('table', { name: 'Recipients' }).getByRole('link', { name: 'Dev Patel' })).toBeVisible({ timeout: 45_000 });

  await owner.goto('/settings/rates');
  await owner.getByRole('button', { name: 'Add rate' }).click();
  const rate = owner.getByRole('dialog');
  await rate.getByRole('combobox', { name: /Model/ }).click();
  await owner.getByRole('option', { name: /Latitude 7450/ }).click();
  await rate.getByRole('textbox', { name: /Rate/ }).fill('500');
  await rate.getByRole('textbox', { name: /Expected deposit/ }).fill('5000');
  await rate.getByRole('button', { name: 'Save rate' }).click();
  await expect(owner.getByText('Rate saved')).toBeVisible({ timeout: 45_000 });

  await owner.goto('/rentals/new');
  await owner.getByRole('combobox', { name: /Customer/ }).click();
  await owner.getByRole('option', { name: legalName }).click();
  await owner.getByRole('combobox', { name: /Who receives/ }).click();
  await owner.getByRole('option', { name: 'Dev Patel' }).click();
  await owner.getByRole('button', { name: 'Next', exact: true }).click();
  await owner.getByRole('combobox', { name: /Laptop model/ }).click();
  await owner.getByRole('option', { name: /Latitude 7450/ }).click();
  await owner.getByRole('spinbutton', { name: /Number of laptops/ }).fill('2');
  await owner.getByRole('button', { name: 'Next', exact: true }).click();
  const start = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
  const end = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
  await owner.getByLabel('Start date').fill(start);
  await owner.getByLabel('End date').fill(end);
  await owner.getByRole('button', { name: 'Next', exact: true }).click();
  await owner.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(owner.getByRole('region', { name: 'Price' })).toContainText('₹', { timeout: 45_000 });
  await owner.getByRole('button', { name: /^Reserve for/ }).click();
  await expect(owner).toHaveURL(/\/rentals\/[0-9a-f-]{36}$/, { timeout: 60_000 });
  const rentalId = /\/rentals\/([0-9a-f-]{36})$/.exec(owner.url())?.[1] ?? '';
  const header = owner.locator('[data-record-header]');
  await expect(header).toContainText('Reserved', { timeout: 45_000 });
  const lines = await rentalLinesOf(rentalId);
  expect(lines).toHaveLength(2);
  const [lineA, lineB] = lines;
  if (lineA === undefined || lineB === undefined) throw new Error('The rental has no two lines');

  await proposeAction(owner, rentalId, 'DELIVER', [lineA.businessId]);
  await assignToMeAndStart(owner);

  await owner.goto('/actions');
  await expect(owner.getByRole('heading', { level: 1, name: 'Actions' })).toBeVisible();
  await owner.getByRole('group', { name: /^Delivery/ }).getByRole('button').first().click();
  await expect(owner).toHaveURL(/\/actions\/[0-9a-f-]{36}$/, { timeout: 45_000 });
  await owner.locator('[data-record-header]').getByRole('link', { name: /handover/i }).click();

  await expect(owner.getByRole('heading', { level: 1, name: `Hand over to ${legalName}` })).toBeVisible({ timeout: 60_000 });
  await owner.getByRole('textbox', { name: 'Serial' }).fill(lineA.serial);
  await owner.getByRole('button', { name: 'Add' }).click();
  await expect(owner.getByRole('listitem').filter({ hasText: lineA.businessId })).toContainText('Scanned');
  await owner.getByRole('radio', { name: 'Packed' }).check();
  await owner.getByRole('button', { name: 'Next: photos and signature' }).click();
  const region = owner.getByRole('region', { name: `Photos for ${lineA.businessId}` });
  await region.getByLabel('Choose photo files').setInputFiles(photo);
  await expect(region.getByRole('status').first()).toContainText('1 of 1 photos stored', { timeout: 90_000 });
  await expect(owner.getByRole('button', { name: 'Read the terms' })).toBeVisible();
  await owner.getByRole('radio', { name: 'Type full name instead' }).check();
  await owner.getByRole('textbox', { name: /Full name/ }).fill('Dev Patel');
  await owner.getByRole('checkbox', { name: 'I confirm this is my signature' }).check();
  await owner.getByRole('button', { name: /Complete 1 handover/ }).click();
  await expect(owner.getByText('1 handed over · 0 not accepted')).toBeVisible({ timeout: 30_000 });

  const staff = await staffApi(space.owner.context);
  await readyForAcknowledgement(staff, { rentalId, lineId: lineB.lineId, assetId: lineB.assetId, serial: lineB.serial, recipientEmail }, ['Charger']);

  await staff.send('link.issue', { purpose: 'handover_ack', target: { rental_line_id: lineB.lineId }, requires_otp: true, email_it: true });
  const url = await waitForEmailMatch(recipientEmail, linkUrlIn);
  const codesBefore = await countEmailsMatching(recipientEmail, linkCodeIn);
  const recipient = await actor(recipientEmail);
  await recipient.page.goto(url);
  await expect(recipient.page.getByRole('heading', { level: 1, name: 'Receipt of your device' })).toBeVisible({ timeout: 30_000 });
  await recipient.page.getByRole('textbox', { name: 'Enter your code' }).pressSequentially(await waitForEmailMatch(recipientEmail, linkCodeIn, { skip: codesBefore }));
  await expect(recipient.page.getByRole('heading', { level: 2, name: 'Confirm you received this device' })).toBeVisible();
  await recipient.page.getByRole('textbox', { name: 'Your full name' }).fill('Dev Patel');
  await recipient.page.getByRole('checkbox', { name: /I accept the terms/ }).check();
  await recipient.page.getByRole('button', { name: 'I received this' }).click();
  await expect(recipient.page.getByRole('heading', { level: 1, name: 'Done' })).toBeVisible();
  expect(await recipient.page.context().cookies()).toEqual([]);
  expect(await acknowledgementOf(lineB.lineId)).toMatchObject({ method: 'link_ack', signerName: 'Dev Patel', lineStatus: 'out', actionState: 'completed' });

  await owner.goto(`/rentals/${rentalId}`);
  await expect(header).toContainText('Active', { timeout: 60_000 });
  await expect(owner.locator('[data-contract]')).toBeVisible();
  await expect(owner.locator('[data-contract]').getByRole('link', { name: /Download/ }).or(owner.locator('[data-contract]').getByText(/being prepared|Terms version/).first())).toBeVisible({ timeout: 60_000 });

  await owner.getByRole('button', { name: 'Record deposit' }).click();
  const record = owner.getByRole('dialog');
  for (const field of await record.getByRole('textbox', { name: /^Amount for/ }).all()) await field.fill('2500');
  await record.getByRole('button', { name: /^Record/ }).click();
  await expect(owner.getByText('Deposit recorded')).toBeVisible({ timeout: 45_000 });

  await proposeAction(owner, rentalId, 'RETURN', [lineA.businessId, lineB.businessId]);
  await assignToMeAndStart(owner);
  await owner.locator('[data-record-header]').getByRole('link', { name: /return/i }).click();
  await expect(owner.getByRole('heading', { level: 1, name: `Receive return from ${legalName}` })).toBeVisible({ timeout: 60_000 });
  for (const line of lines) {
    await owner.getByRole('textbox', { name: 'Serial' }).fill(line.serial);
    await owner.getByRole('button', { name: 'Add' }).click();
    await expect(owner.getByRole('listitem').filter({ hasText: line.businessId })).toContainText('Received');
  }
  const receive = owner.getByRole('button', { name: 'Receive 2 laptops' });
  await expect
    .poll(
      async () => {
        for (const came of await owner.getByRole('radio', { name: 'Came back' }).all()) if (!(await came.isChecked())) await came.check();
        return receive.isEnabled();
      },
      { timeout: 180_000, intervals: [1_000] },
    )
    .toBe(true);
  await owner.getByRole('button', { name: 'Receive 2 laptops' }).click();
  await expect(owner.getByText('2 of 2 received. 0 still out.')).toBeVisible({ timeout: 45_000 });
  await owner.getByRole('link', { name: 'Inspect now' }).click();

  for (const [index, line] of lines.entries()) {
    await expect(owner.getByRole('heading', { level: 1, name: `Inspect: ${line.businessId}` })).toBeVisible({ timeout: 45_000 });
    await expect(owner.getByRole('radio', { name: 'Pass' })).toHaveCount(6);
    for (const pass of await owner.getByRole('radio', { name: 'Pass' }).all()) await pass.check();
    await owner.getByRole('radio', { name: /^Grade A/ }).check();
    await owner.getByRole('button', { name: 'Save inspection' }).click();
    await expect(owner.getByText('Inspection saved.')).toBeVisible({ timeout: 45_000 });
    await owner.getByRole('button', { name: 'Mark ready' }).click();
    await expect(owner.getByText(`${line.businessId} is available`)).toBeVisible({ timeout: 45_000 });
    if (index === 0) await owner.getByRole('link', { name: 'Next' }).click();
  }

  await owner.goto(`/rentals/${rentalId}`);
  await expect(header).toContainText('Completed', { timeout: 60_000 });
  for (const round of lines.keys()) {
    if (round > 0) await expect(owner.getByRole('button', { name: 'Release deposit' })).toBeVisible();
    await owner.getByRole('button', { name: 'Release deposit' }).click();
    const release = owner.getByRole('dialog');
    await release.getByRole('button', { name: 'Release deposit' }).click();
    await expect(release).toBeHidden({ timeout: 45_000 });
    await expect(owner.getByRole('status').filter({ hasText: 'Deposit released' })).toBeVisible({ timeout: 45_000 });
  }

  await owner.goto('/actions');
  await expect(owner.getByRole('heading', { level: 1, name: 'Actions' })).toBeVisible();
  await expect(owner.getByText('No actions yet. Propose one from an asset or rental.')).toBeVisible({ timeout: 45_000 });

  const other = await workspace();
  await other.owner.page.goto(`/rentals/${rentalId}`);
  await expect(other.owner.page.getByRole('paragraph').filter({ hasText: 'This rental is not on this device' })).toBeVisible({ timeout: 45_000 });
  await expect(other.owner.page.locator('body')).not.toContainText(legalName);
});
