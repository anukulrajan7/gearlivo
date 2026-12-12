import { expect, test } from '@playwright/test';
import type { BrowserContext, Page } from '@playwright/test';
import type { Harness, ScanResult } from './main.ts';

const sessionSecret = 'SESSIONCOOKIE-7f3a9c1e5b2d4a60';
const jwtSecret = 'POWERSYNCJWT-c41d0b9e77aa3f12';
const queueMarker = 'QUEUEMARKER-orgA-serial-Q123456';
const replicaMarker = 'REPLICAMARKER-orgA-serial-R654321';
const commandId = '0190a000-0000-7000-8000-00000000000a';

interface Seen {
  tokenCookies: string[];
  signOutCookies: string[];
}

declare global {
  interface Window {
    harness: Harness;
  }
}

async function prepare(context: BrowserContext, page: Page): Promise<Seen> {
  const seen: Seen = { tokenCookies: [], signOutCookies: [] };
  await context.addCookies([{ name: 'gearlivo_session', value: sessionSecret, domain: 'localhost', path: '/auth', httpOnly: true, secure: false, sameSite: 'Strict' }]);
  await page.route('**/auth/token', async (route) => {
    seen.tokenCookies.push((await route.request().allHeaders())['cookie'] ?? '');
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ token: jwtSecret, expiresIn: 300 }) });
  });
  await page.route('**/auth/sign-out', async (route) => {
    seen.signOutCookies.push((await route.request().allHeaders())['cookie'] ?? '');
    await route.fulfill({ status: 204, body: '' });
  });
  await page.route('**/powersync/**', (route) => route.abort());
  await page.goto('/');
  await page.waitForFunction(() => 'harness' in window);
  return seen;
}

function scan(page: Page, needles: string[]): Promise<ScanResult> {
  return page.evaluate((n) => window.harness.scanOpfs(n), needles);
}

test('CMT-029: secure_delete is on after open', async ({ page, context }) => {
  await prepare(context, page);
  expect(await page.evaluate(() => window.harness.open())).toBe(1);
});

test('CMT-029: sign-out leaves no OPFS file and no marker; before sign-out the raw bytes hold it', async ({ page, context }) => {
  const seen = await prepare(context, page);
  await page.evaluate(() => window.harness.open());
  await page.evaluate(({ id, q, r }) => window.harness.writeMarkers(id, q, r), { id: commandId, q: queueMarker, r: replicaMarker });

  const before = await scan(page, [queueMarker, replicaMarker]);
  test.info().annotations.push({ type: 'opfs-before-sign-out', description: JSON.stringify(before) });
  expect(before.files.length).toBeGreaterThan(0);
  expect(before.found[queueMarker]?.length ?? 0, 'positive control: queue marker in raw OPFS bytes').toBeGreaterThan(0);
  expect(before.found[replicaMarker]?.length ?? 0, 'positive control: replica marker in raw OPFS bytes').toBeGreaterThan(0);

  await page.evaluate(() => window.harness.signOut());

  const after = await scan(page, [queueMarker, replicaMarker]);
  test.info().annotations.push({ type: 'opfs-after-sign-out', description: JSON.stringify(after) });
  expect(after.files).toEqual([]);
  expect(after.found).toEqual({});
  expect(seen.signOutCookies.length).toBe(1);
  expect(seen.signOutCookies[0]).toContain(sessionSecret);
});

test('CMT-029: a removed queue row is zeroed in the raw file because secure_delete is on', async ({ page, context }) => {
  await prepare(context, page);
  await page.evaluate(() => window.harness.open());
  await page.evaluate(({ id, q, r }) => window.harness.writeMarkers(id, q, r), { id: commandId, q: queueMarker, r: replicaMarker });
  expect((await scan(page, [queueMarker])).found[queueMarker]?.length ?? 0).toBeGreaterThan(0);
  await page.evaluate((id) => window.harness.removeQueueRow(id), commandId);
  expect(await page.evaluate(() => window.harness.queueCount())).toBe(0);
  const after = await scan(page, [queueMarker, replicaMarker]);
  expect(after.found[queueMarker]).toBeUndefined();
  expect(after.found[replicaMarker]?.length ?? 0, 'unrelated row still present').toBeGreaterThan(0);
});

test('CMT-055: the session cookie and the PowerSync token are in no OPFS file, localStorage, sessionStorage or IndexedDB', async ({ page, context }) => {
  const seen = await prepare(context, page);
  await page.evaluate(() => window.harness.open());
  await page.evaluate(({ id, q, r }) => window.harness.writeMarkers(id, q, r), { id: commandId, q: queueMarker, r: replicaMarker });

  const credentials = (await page.evaluate(() => window.harness.fetchCredentials())) as { token: string };
  expect(credentials.token).toBe(jwtSecret);
  await page.evaluate(() => window.harness.connect());
  expect(seen.tokenCookies.length).toBeGreaterThan(0);
  expect(seen.tokenCookies.every((cookie) => cookie.includes(`gearlivo_session=${sessionSecret}`))).toBe(true);

  const opfs = await scan(page, [sessionSecret, jwtSecret, replicaMarker]);
  expect(opfs.found[replicaMarker]?.length ?? 0, 'positive control').toBeGreaterThan(0);
  expect(opfs.found[sessionSecret]).toBeUndefined();
  expect(opfs.found[jwtSecret]).toBeUndefined();

  const storage = await page.evaluate((n) => window.harness.scanBrowserStorage(n), [sessionSecret, jwtSecret]);
  expect(storage).toEqual({ [sessionSecret]: false, [jwtSecret]: false });
  expect(await page.evaluate(() => document.cookie)).not.toContain(sessionSecret);
});
