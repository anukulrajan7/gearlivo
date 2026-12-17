import path from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { inviteUrlFor } from '../src/database.ts';
import { acceptInvite, addAsset, addModel, expect, inviteMember, signIn, test, uniqueEmail } from '../src/fixtures.ts';
import { findOffenders } from '../src/overflow.ts';

const widths = [1280, 1024] as const;
const height = 800;
const snapshots = path.join(import.meta.dirname, '../snapshots/en-XA');

interface Screen {
  readonly name: string;
  readonly path: string;
  readonly ready: (page: Page) => Locator;
}

const firstHeading = (page: Page): Locator => page.getByRole('heading', { level: 1 }).first();

// DST-077 (start): the slice-1 web screens in the pseudo-locale en-XA (at least 40% longer text). The dev-only ?lng=en-XA switch is read
// once when the page loads (apps/web/src/main.tsx), so every screen is a full page load. The screenshots are artefacts for a person to
// look at, not baselines: the names are fixed, the data in them (business name, email, serial) differs per run.
async function snapAll(page: Page, screens: readonly Screen[]): Promise<void> {
  for (const width of widths) {
    await page.setViewportSize({ width, height });
    for (const screen of screens) {
      await page.goto(`${screen.path}?lng=en-XA`);
      await expect(firstHeading(page)).toBeVisible();
      await expect(screen.ready(page).first()).toBeVisible({ timeout: 45_000 });
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(findOffenders), `${screen.name} at ${String(width)}`).toEqual([]);
      await page.screenshot({ path: path.join(snapshots, `${screen.name}-${String(width)}.png`), fullPage: true });
    }
  }
}

test('DST-077: sign-in and create workspace in en-XA at 1280 and 1024 have no sideways page scroll and no clipped text', async ({ actor }) => {
  const { page, email } = await actor();
  await snapAll(page, [{ name: 'sign-in', path: '/sign-in', ready: (p) => p.getByRole('textbox') }]);
  await page.goto('/sign-in');
  await signIn(page, email);
  await snapAll(page, [{ name: 'workspace-new', path: '/workspace/new', ready: (p) => p.getByRole('checkbox') }]);
});

test('DST-077: home, assets, asset detail, add asset, models, team, member detail and account in en-XA at 1280 and 1024 have no sideways page scroll and no clipped text', async ({ workspace, actor }) => {
  const { owner, orgName } = await workspace();
  const { page } = owner;
  await addModel(page, 'Dell', 'Latitude 5440');
  const serial = `XA-${Date.now().toString(36).toUpperCase()}`;
  const detailUrl = new URL(await addAsset(page, 'Latitude 5440', serial));
  const member = await actor(uniqueEmail('xa-member'));
  await inviteMember(page, member.email, 'warehouse');
  await acceptInvite(member.page, member.email, await inviteUrlFor(member.email), orgName);

  await page.goto('/settings/team');
  await page.getByRole('table', { name: 'Team members' }).getByRole('row').filter({ hasText: member.email }).getByRole('link').click({ timeout: 45_000 });
  await expect(page).toHaveURL(/\/settings\/team\/[0-9a-f-]{36}$/);
  const memberPath = new URL(page.url()).pathname;
  await page.goto('/assets');
  await expect(page.getByRole('table').getByRole('row').filter({ hasText: serial })).toBeVisible({ timeout: 45_000 });

  await snapAll(page, [
    { name: 'home', path: '/', ready: (p) => p.getByRole('main') },
    { name: 'assets', path: '/assets', ready: (p) => p.getByRole('row').filter({ hasText: serial }) },
    { name: 'asset-detail', path: detailUrl.pathname, ready: (p) => p.getByRole('heading', { level: 1, name: /Latitude/ }) },
    { name: 'asset-new', path: '/assets/new', ready: (p) => p.getByRole('combobox').first() },
    { name: 'models', path: '/assets/models', ready: (p) => p.getByRole('link', { name: /Latitude/ }) },
    { name: 'team', path: '/settings/team', ready: (p) => p.getByRole('row').filter({ hasText: member.email }) },
    { name: 'member-detail', path: memberPath, ready: (p) => p.getByRole('combobox').first() },
    { name: 'account', path: '/account', ready: (p) => p.getByRole('textbox').first() },
  ]);
});
