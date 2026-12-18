import { randomBytes } from 'node:crypto';
import { expect, test as base } from '@playwright/test';
import type { Browser, BrowserContext, Page } from '@playwright/test';
import { dockerDownMessage } from './config.ts';
import { inviteUrlFor } from './database.ts';
import { dockerIsUp } from './docker.ts';
import { countEmails, nextSignInEmail } from './mailpit.ts';

export type Role = 'owner' | 'operations' | 'warehouse' | 'technician';

export interface Actor {
  readonly page: Page;
  readonly context: BrowserContext;
  readonly email: string;
}

export interface Workspace {
  readonly owner: Actor;
  readonly orgName: string;
}

export function uniqueEmail(label: string): string {
  return `${label}-${randomBytes(4).toString('hex')}@e2e.gearlivo.test`;
}

export function uniqueOrgName(): string {
  return `Org ${randomBytes(3).toString('hex')}`;
}

const roleLabels: Readonly<Record<Role, RegExp>> = {
  owner: /^Owner:/,
  operations: /^Operations:/,
  warehouse: /^Warehouse:/,
  technician: /^Technician:/,
};

export const roleNames: Readonly<Record<Role, string>> = { owner: 'Owner', operations: 'Operations', warehouse: 'Warehouse', technician: 'Technician' };

// WSP-061: email first, the code cells on the same page. The code is read from Mailpit, the way a person reads their inbox.
export async function signIn(page: Page, email: string): Promise<void> {
  const seen = await countEmails(email);
  await page.getByRole('textbox', { name: /Work email/ }).fill(email);
  await page.getByRole('button', { name: 'Send code' }).click();
  const { code } = await nextSignInEmail(email, seen);
  await page.getByRole('textbox', { name: 'Enter your code' }).pressSequentially(code);
  await expect(page.getByRole('textbox', { name: 'Enter your code' })).toBeHidden();
}

export async function createWorkspace(page: Page, orgName: string): Promise<void> {
  await expect(page.getByRole('heading', { level: 1, name: 'Create your workspace' })).toBeVisible();
  await page.getByRole('textbox', { name: /Business name/ }).fill(orgName);
  await page.getByRole('checkbox', { name: /I accept the Terms of Service/ }).check();
  await page.getByRole('button', { name: 'Create workspace' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();
}

export async function addModel(page: Page, make: string, name: string): Promise<void> {
  await page.goto('/assets/models/new');
  await page.getByRole('textbox', { name: /Make/ }).fill(make);
  await page.getByRole('textbox', { name: /Model name/ }).fill(name);
  await page.getByRole('combobox', { name: /Category/ }).click();
  await page.getByRole('option', { name: 'Laptop' }).click();
  await page.getByRole('button', { name: 'Save model' }).click();
  await expect(page).toHaveURL(/\/assets\/models\/[0-9a-f-]{36}$/, { timeout: 45_000 });
  await expect(page.getByRole('heading', { level: 1, name: 'Edit model' })).toBeVisible();
}

// Returns the detail page URL of the new asset.
export async function addAsset(page: Page, modelName: string, serial: string): Promise<string> {
  await page.goto('/assets/new');
  await page.getByRole('combobox', { name: /Model/ }).click();
  await page.getByRole('option', { name: new RegExp(modelName) }).click();
  await page.getByRole('textbox', { name: /Serial number/ }).fill(serial);
  await page.getByRole('button', { name: 'Save asset' }).click();
  await expect(page).toHaveURL(/\/assets\/[0-9a-f-]{36}$/, { timeout: 45_000 });
  return page.url();
}

export async function inviteMember(owner: Page, email: string, role: Role): Promise<void> {
  await owner.goto('/settings/team');
  await owner.getByRole('button', { name: 'Invite member' }).click();
  const dialog = owner.getByRole('dialog', { name: 'Invite a team member' });
  await dialog.getByRole('textbox', { name: /Email/ }).fill(email);
  await dialog.getByRole('radio', { name: roleLabels[role] }).check();
  await dialog.getByRole('button', { name: 'Send invite' }).click();
  await expect(owner.getByRole('status').filter({ hasText: `Invite sent to ${email}` })).toBeVisible();
}

export async function acceptInvite(page: Page, email: string, link: string, orgName: string): Promise<void> {
  await page.goto(link);
  await page.getByRole('link', { name: 'Sign in to join' }).click();
  await signIn(page, email);
  await expect(page.getByRole('paragraph').filter({ hasText: `Signed in as ${email}` })).toBeVisible();
  await page.getByRole('checkbox', { name: /I accept the Terms of Service/ }).check();
  await page.getByRole('button', { name: `Join ${orgName}` }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();
}

interface Fixtures {
  dockerGate: undefined;
  actor: (email?: string) => Promise<Actor>;
  workspace: () => Promise<Workspace>;
  joinWorkspace: (workspace: Workspace, role: Role, label: string) => Promise<Actor>;
}

async function openActor(browser: Browser, email: string, opened: BrowserContext[]): Promise<Actor> {
  const context = await browser.newContext();
  opened.push(context);
  return { context, page: await context.newPage(), email };
}

export const test = base.extend<Fixtures>({
  dockerGate: [
    async ({}, use, testInfo) => {
      testInfo.skip(!dockerIsUp(), dockerDownMessage);
      await use(undefined);
    },
    { auto: true },
  ],
  actor: async ({ browser }, use) => {
    const opened: BrowserContext[] = [];
    await use((email = uniqueEmail('user')) => openActor(browser, email, opened));
    await Promise.all(opened.map((context) => context.close()));
  },
  workspace: async ({ actor }, use) => {
    await use(async () => {
      const owner = await actor(uniqueEmail('owner'));
      const orgName = uniqueOrgName();
      await owner.page.goto('/sign-in');
      await signIn(owner.page, owner.email);
      await createWorkspace(owner.page, orgName);
      return { owner, orgName };
    });
  },
  joinWorkspace: async ({ actor }, use) => {
    await use(async (workspace, role, label) => {
      const member = await actor(uniqueEmail(label));
      await inviteMember(workspace.owner.page, member.email, role);
      await acceptInvite(member.page, member.email, await inviteUrlFor(member.email), workspace.orgName);
      return member;
    });
  },
});

export { expect };
