import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axeViolations, createWorld, expectNoMissingKeys, queueEntry, userId } from './harness.tsx';
import type { World } from './harness.tsx';

afterEach(() => {
  expectNoMissingKeys();
  vi.restoreAllMocks();
});

async function home(world: World): Promise<ReturnType<World['open']>> {
  const view = world.open('/');
  await screen.findByRole('heading', { level: 1, name: 'Home' });
  return view;
}

function indicator(view: { container: HTMLElement }): HTMLElement {
  const found = view.container.querySelector<HTMLElement>('[data-sync-indicator]');
  if (found === null) throw new Error('no sync indicator');
  return found;
}

describe('app frame: landmarks, focus and title (SHL-S03)', () => {
  it('SHT-049: the first Tab lands on "Skip to main content", it moves focus to main, and axe finds no violation', async () => {
    const user = userEvent.setup();
    const world = await createWorld();
    const view = await home(world);
    await user.tab();
    const skip = screen.getByRole('link', { name: 'Skip to main content' });
    expect(skip).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('main')).toHaveFocus();
    expect(await axeViolations(view.container)).toEqual([]);
  });

  it('SHT-050: the frame exposes one banner, a navigation named Primary, a Breadcrumb navigation in the page header, and a single main', async () => {
    const world = await createWorld();
    world.open('/assets');
    await screen.findByRole('heading', { level: 1, name: 'Assets' });
    expect(screen.getAllByRole('banner')).toHaveLength(1);
    expect(screen.getAllByRole('main')).toHaveLength(1);
    expect(screen.getByRole('navigation', { name: 'Primary' })).toBeInTheDocument();
    expect(within(screen.getByRole('main')).getByRole('navigation', { name: 'Breadcrumb' })).toBeInTheDocument();
  });

  it('SHT-051: after a route change the title changes, focus is on the h1 and the live region says the page', async () => {
    const world = await createWorld();
    const view = await home(world);
    await waitFor(() => {
      expect(document.title).toBe('Home · Gearlivo');
    });
    await act(async () => {
      await world.router?.navigate({ to: '/assets' });
    });
    const heading = await screen.findByRole('heading', { level: 1, name: 'Assets' });
    await waitFor(() => {
      expect(document.title).toBe('Assets · Gearlivo');
    });
    expect(heading).toHaveFocus();
    expect(view.container.querySelector('[data-route-announcer]')).toHaveTextContent('Assets · Gearlivo');
  });

  it('SHT-015: the breadcrumb is the first line of the page header, its last crumb is not a link, and the top bar holds none', async () => {
    const world = await createWorld();
    world.open('/assets');
    await screen.findByRole('heading', { level: 1, name: 'Assets' });
    const crumbs = within(screen.getByRole('navigation', { name: 'Breadcrumb' }));
    expect(crumbs.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/');
    expect(crumbs.queryByRole('link', { name: 'Assets' })).toBeNull();
    expect(crumbs.getByText('Assets')).toHaveAttribute('aria-current', 'page');
    expect(within(screen.getByRole('banner')).queryByRole('navigation', { name: 'Breadcrumb' })).toBeNull();
  });

  it('SHT-016: every sidebar item has an accessible name and a tooltip, and the drawer trigger opens the same navigation (viewport widths are in DESIGN-REVIEW.md)', async () => {
    const user = userEvent.setup();
    const world = await createWorld();
    await home(world);
    const nav = within(screen.getByRole('navigation', { name: 'Primary' }));
    for (const name of ['Home', 'Assets', 'Settings']) expect(nav.getByRole('link', { name })).toBeInTheDocument();
    await user.hover(nav.getByRole('link', { name: 'Assets' }));
    expect(await screen.findByRole('tooltip', undefined, { timeout: 3000 })).toHaveTextContent('Assets');
    await user.click(screen.getByRole('button', { name: 'Open menu' }));
    const drawer = await screen.findByRole('dialog');
    expect(within(drawer).getByRole('navigation', { name: 'Primary' })).toBeInTheDocument();
    expect(within(drawer).getByRole('link', { name: 'Settings' })).toBeInTheDocument();
  });

  it('SHT-017: the frame has no bell, inbox, chat, mention or activity-feed control and no such route in the sidebar', async () => {
    const world = await createWorld();
    const view = await home(world);
    const banned = /notification|inbox|chat|mention|activity|\bfeed\b|\bbell\b/i;
    const names = [...screen.getAllByRole('link'), ...screen.getAllByRole('button')].map((element) => element.getAttribute('aria-label') ?? element.textContent);
    expect(names.filter((name) => banned.test(name))).toEqual([]);
    expect(view.container.querySelectorAll('[data-notification], [data-inbox], [data-chat]')).toHaveLength(0);
  });

  it('SHT-078: moving between routes keeps the sidebar and top bar mounted and replaces only the main content', async () => {
    const world = await createWorld();
    await home(world);
    const sidebar = screen.getByRole('navigation', { name: 'Primary' });
    const topBar = screen.getByRole('banner');
    for (const to of ['/assets', '/settings/team'] as const) {
      await act(async () => {
        await world.router?.navigate({ to });
      });
    }
    await screen.findByRole('heading', { level: 1, name: 'Team' });
    expect(screen.getByRole('navigation', { name: 'Primary' })).toBe(sidebar);
    expect(screen.getByRole('banner')).toBe(topBar);
    expect(sidebar.isConnected && topBar.isConnected).toBe(true);
  });

  it('SHT-085: the SupportSessionBar slot sits above the top bar, outside main, and has no content or height without a grant', async () => {
    const world = await createWorld();
    const view = await home(world);
    const slot = view.container.querySelector('[data-support-session-slot]');
    expect(slot).not.toBeNull();
    expect(slot?.childElementCount).toBe(0);
    expect(slot?.compareDocumentPosition(screen.getByRole('banner')) ?? 0).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(screen.getByRole('main').contains(slot)).toBe(false);
  });
});

describe('app frame: top bar and Home slot', () => {
  it('SHT-014: the top bar holds the sidebar trigger, the sync indicator and the user menu in that order, with no breadcrumb and no New button (the search field is v1.x, SHL-013)', async () => {
    const world = await createWorld();
    const view = await home(world);
    const bar = screen.getByRole('banner');
    const trigger = within(bar).getByRole('button', { name: 'Open menu' });
    const sync = indicator(view);
    const menu = within(bar).getByRole('button', { name: 'Account menu for Ravi Kumar' });
    expect(trigger.compareDocumentPosition(sync) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(sync.compareDocumentPosition(menu) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(bar.contains(sync)).toBe(true);
    expect(within(bar).getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual(['Open menu', 'Account menu for Ravi Kumar']);
    expect(within(bar).queryByRole('navigation', { name: 'Breadcrumb' })).toBeNull();
    expect(within(bar).queryByRole('button', { name: /^New/ })).toBeNull();
    expect(within(bar).queryByRole('searchbox')).toBeNull();
  });

  it('SHT-022: for every role the Home route mounts the empty slot and nothing else, with no role-specific markup (SHL-021)', async () => {
    const texts = new Set<string>();
    for (const role of ['owner', 'operations', 'technician', 'warehouse'] as const) {
      const world = await createWorld({ role });
      const view = await home(world);
      const main = within(screen.getByRole('main'));
      expect(main.getAllByRole('heading').map((heading) => heading.textContent)).toEqual(['Home']);
      expect(main.getByText('Your workspace is ready')).toBeInTheDocument();
      expect(main.getByText('Add your first laptop models and assets to start tracking your fleet.')).toBeInTheDocument();
      expect(main.getAllByRole('link').map((link) => link.textContent)).toEqual(['Add a model', 'Add an asset']);
      expect(main.queryByRole('table')).toBeNull();
      expect(main.queryByRole('list')).toBeNull();
      texts.add(screen.getByRole('main').textContent);
      view.unmount();
    }
    expect([...texts]).toEqual(['HomeYour workspace is readyAdd your first laptop models and assets to start tracking your fleet.Add a modelAdd an asset']);
  });
});

describe('app frame: freshness label (CMD-035)', () => {
  const tenMinutes = 10 * 60_000;
  const syncedAgo = (world: World, ms: number): string => new Date(world.sdk.now() - ms).toISOString();

  it('CMD-035: offline with a last sync older than 10 minutes the record says when it was updated; at 9 minutes it does not; online it never does', async () => {
    const world = await createWorld({ connected: false });
    world.adapter.setStatus({ lastSyncedAt: syncedAgo(world, tenMinutes - 60_000) });
    const view = world.open('/assets/models');
    await screen.findByRole('heading', { level: 1, name: 'Models' });
    expect(view.container.querySelector('[data-stale-label]')).toBeNull();
    act(() => {
      world.adapter.setStatus({ lastSyncedAt: syncedAgo(world, tenMinutes + 60_000) });
    });
    const label = await waitFor(() => {
      const found = view.container.querySelector('[data-stale-label]');
      if (found === null) throw new Error('no stale label');
      return found;
    });
    expect(label.textContent).toMatch(/^Updated /);
    act(() => {
      world.adapter.setStatus({ connected: true });
    });
    expect(view.container.querySelector('[data-stale-label]')).toBeNull();
  });
});

describe('app frame: guards and not-available pages', () => {
  it('SHT-019: a technician who opens /settings/team gets the 403 page; an owner gets the Team page', async () => {
    const technician = await createWorld({ role: 'technician' });
    technician.open('/settings/team');
    expect(await screen.findByRole('heading', { level: 1, name: "You don't have access to this page." })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Primary' })).toBeInTheDocument();
  });

  it('SHT-019: an owner and an operations user can open /settings/team', async () => {
    const owner = await createWorld({ role: 'owner' });
    const view = owner.open('/settings/team');
    expect(await screen.findByRole('heading', { level: 1, name: 'Team' })).toBeInTheDocument();
    view.unmount();
    const operations = await createWorld({ role: 'operations' });
    operations.open('/settings/team');
    expect(await screen.findByRole('heading', { level: 1, name: 'Team' })).toBeInTheDocument();
  });

  it('SHT-020: an unknown asset URL and a foreign-looking one render the same 404 markup, with no identifier echoed', async () => {
    const world = await createWorld();
    world.open('/assets/does-not-exist');
    await screen.findByRole('heading', { level: 1, name: "We can't find that." });
    const first = screen.getByRole('main').innerHTML;
    expect(first).not.toContain('does-not-exist');
    act(() => {
      world.router?.history.push('/assets/9f1c2d3e-0000-4000-8000-000000000001');
    });
    await waitFor(() => {
      expect(world.router?.state.location.pathname).toContain('9f1c2d3e');
    });
    await screen.findByRole('heading', { level: 1, name: "We can't find that." });
    expect(screen.getByRole('main').innerHTML.replace(' tabindex="-1"', '')).toBe(first);
  });

  it('SHT-033: the 403 and 404 pages share one layout and neutral copy with no record type or identifier', async () => {
    const forbidden = await createWorld({ role: 'warehouse' });
    const first = forbidden.open('/settings/team');
    await screen.findByRole('heading', { level: 1, name: "You don't have access to this page." });
    const html403 = screen.getByRole('main').innerHTML.replace(' tabindex="-1"', '').replace("You don't have access to this page.", 'TITLE');
    first.unmount();
    const missing = await createWorld({ role: 'warehouse' });
    missing.open('/nowhere/at-all');
    await screen.findByRole('heading', { level: 1, name: "We can't find that." });
    const html404 = screen.getByRole('main').innerHTML.replace(' tabindex="-1"', '').replace("We can't find that.", 'TITLE');
    expect(html404).toBe(html403);
    expect(html404).not.toMatch(/nowhere|asset|rental|team/i);
  });

  it('SHT-034: a screen that throws shows the per-route ErrorState with the frame kept, and a root throw shows the root boundary', async () => {
    vi.spyOn(globalThis.console, 'error').mockImplementation(() => undefined);
    const world = await createWorld();
    const real = world.i18n.t;
    vi.spyOn(world.i18n, 't').mockImplementation((key, values) => {
      if (key === 'cat.list.search') throw new Error('boom SELECT secret FROM asset');
      return real(key, values);
    });
    const view = world.open('/assets');
    expect(await screen.findByRole('heading', { level: 1, name: 'Something went wrong' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to Home' })).toBeInTheDocument();
    expect(screen.getByText(/^Reference: [0-9a-f]{8}$/)).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Primary' })).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/boom|SELECT|secret/);
    view.unmount();

    vi.spyOn(world.i18n, 't').mockImplementation((key, values) => {
      if (key === 'shl.nav.skip') throw new Error('root boom');
      return real(key, values);
    });
    world.open('/');
    expect(await screen.findByRole('heading', { level: 1, name: 'Something went wrong' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Primary' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Go to Home' })).toHaveAttribute('href', '/');
  });
});

describe('app frame: user menu and sign-out (SHL-S11)', () => {
  it('SHT-021: the user menu offers Profile & sessions and Sign out, and no org switcher in v1 (Unsynced changes waits for its screen, plan 7.8)', async () => {
    const user = userEvent.setup();
    const world = await createWorld();
    await home(world);
    await user.click(screen.getByRole('button', { name: 'Account menu for Ravi Kumar' }));
    const menu = await screen.findByRole('menu');
    expect(within(menu).getByRole('menuitem', { name: 'Profile & sessions' })).toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: 'Sign out' })).toBeInTheDocument();
    expect(within(menu).queryByText(/org|organi[sz]ation/i)).toBeNull();
  });

  it('DST-037: sign-out is a ConfirmDangerous: role alertdialog, focus on Cancel, Esc cancels, and confirm signs out', async () => {
    const user = userEvent.setup();
    const world = await createWorld();
    await home(world);
    await user.click(screen.getByRole('button', { name: 'Account menu for Ravi Kumar' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Sign out' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus();
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).toBeNull();
    });
    expect(world.signOutCalls.count).toBe(0);
    await user.click(screen.getByRole('button', { name: 'Account menu for Ravi Kumar' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Sign out' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in to Gearlivo' })).toBeInTheDocument();
    expect(world.signOutCalls.count).toBe(1);
  });

  it('CMD-050: with unsynced changes the dialog shows the count, disables Sync now offline, and asks twice before discarding', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ connected: false });
    await world.adapter.enqueueCommand(queueEntry('00000000-0000-7000-8000-0000000000a1', userId));
    await world.adapter.enqueueCommand(queueEntry('00000000-0000-7000-8000-0000000000a2', userId));
    await home(world);
    await user.click(screen.getByRole('button', { name: 'Account menu for Ravi Kumar' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Sign out' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(/2 changes haven't reached the server/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Sync now' })).toHaveAttribute('aria-disabled', 'true');
    await user.click(within(dialog).getByRole('button', { name: 'Sign out and discard' }));
    expect(world.signOutCalls.count).toBe(0);
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Discard 2 changes and sign out' }));
    await waitFor(() => {
      expect(world.signOutCalls.count).toBe(1);
    });
  });
});

describe('app frame: sync indicator and banner slot', () => {
  it('CMT-044: the top-bar indicator shows Synced, Offline, Syncing, N unsynced and Sync paused in turn, each with icon and text (SHL-026 states)', async () => {
    const world = await createWorld();
    const view = await home(world);
    const expectState = (state: string, text: string): void => {
      const chip = indicator(view);
      expect(chip).toHaveAttribute('data-state', state);
      expect(chip).toHaveTextContent(text);
      expect(chip.querySelector('svg')).not.toBeNull();
    };
    expectState('synced', 'Synced');
    act(() => {
      world.adapter.setStatus({ connected: false });
    });
    expectState('offline', 'Offline');
    act(() => {
      world.adapter.setStatus({ connected: true, syncing: true });
    });
    expectState('syncing', 'Syncing…');
    act(() => {
      world.adapter.setStatus({ syncing: false });
    });
    await act(async () => {
      await world.adapter.enqueueCommand(queueEntry('00000000-0000-7000-8000-0000000000b1', userId));
    });
    expectState('unsynced', '1 unsynced');
    act(() => {
      world.sdk.session.markReauthRequired();
    });
    expectState('sync-paused', 'Sync paused: sign in');
  });

  it('SHT-053: the indicator never relies on colour or motion alone: every state has an icon and a word, and the page uses no animation class (zoom, dark and clipping are in DESIGN-REVIEW.md)', async () => {
    const world = await createWorld({ connected: false });
    const view = await home(world);
    const chip = indicator(view);
    expect(chip.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(chip).toHaveTextContent('Offline');
    expect(view.container.innerHTML).not.toMatch(/animate-/);
  });

  it('SHT-080: one banner at a time by priority: offline over held, update over offline, re-auth over offline, and the next shows when the higher clears', async () => {
    const world = await createWorld({ connected: false, minWebVersion: '9.0.0' });
    await world.adapter.enqueueCommand(queueEntry('00000000-0000-7000-8000-0000000000c1', 'other-user'));
    const view = await home(world);
    const slot = (): HTMLElement => {
      const found = view.container.querySelector<HTMLElement>('[data-offline-banner]');
      if (found === null) throw new Error('no banner slot');
      return found;
    };
    expect(slot()).toHaveTextContent('Offline: you can scan');
    expect(slot()).not.toHaveTextContent('unsynced change');
    act(() => {
      world.adapter.setStatus({ connected: true });
    });
    expect(slot()).toHaveTextContent('1 unsynced change from another user is held on this device.');
    act(() => {
      world.adapter.setStatus({ connected: false });
      world.sdk.flags.set({ ...world.sdk.flags.getSnapshot(), updateRequired: true });
    });
    expect(slot()).toHaveTextContent('Update Gearlivo to continue');
    expect(slot()).not.toHaveTextContent('Offline: you can scan');
    act(() => {
      world.sdk.flags.set({ ...world.sdk.flags.getSnapshot(), updateRequired: false });
      world.sdk.session.markReauthRequired();
    });
    expect(slot()).toHaveTextContent('Sign in again to sync');
    expect(slot()).not.toHaveTextContent('Offline: you can scan');
  });

  it('DST-044: when the browser goes offline an online-only action shows "Needs connection" and the banner uses the commands-and-sync copy', async () => {
    const world = await createWorld({ connected: false });
    world.open('/account');
    await screen.findByRole('heading', { level: 1, name: 'Profile & sessions' });
    const save = screen.getByRole('button', { name: 'Save' });
    expect(save).toHaveAttribute('aria-disabled', 'true');
    expect(save).toHaveAccessibleDescription('Needs connection');
    expect(screen.getByText(/^Offline: you can scan/)).toBeInTheDocument();
  });
});

describe('app frame: re-auth and update dialogs', () => {
  it('SHT-028: an expired session opens the re-auth dialog with the email locked and the queue intact; the right code closes it', async () => {
    const user = userEvent.setup();
    const world = await createWorld();
    await world.adapter.enqueueCommand(queueEntry('00000000-0000-7000-8000-0000000000d1', userId));
    await home(world);
    act(() => {
      world.sdk.session.markReauthRequired();
    });
    const dialog = await screen.findByRole('dialog', { name: 'Sign in again' });
    expect(within(dialog).getByText('ravi@acme.in')).toBeInTheDocument();
    expect(within(dialog).getByText(/1 saved change will upload after you sign in as ravi@acme.in/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Send code' }));
    const sent = world.requests.find((request) => request.path === '/auth/code/request');
    expect(sent?.body).toEqual({ email: 'ravi@acme.in' });
    await user.type(await within(dialog).findByRole('textbox'), '123456');
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Sign in again' })).toBeNull();
    });
    expect(world.sdk.session.store.getSnapshot().state).toBe('signed-in');
    expect(await world.adapter.queue.list()).toHaveLength(1);
  });

  it('SHT-029: "Not now" leaves the app readable, the indicator reads "Sync paused: sign in", and writes are disabled with the reason in words', async () => {
    const user = userEvent.setup();
    const world = await createWorld();
    const view = world.open('/account');
    await screen.findByRole('heading', { level: 1, name: 'Profile & sessions' });
    act(() => {
      world.sdk.session.markReauthRequired();
    });
    await user.click(await screen.findByRole('button', { name: 'Not now (read only)' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(indicator(view)).toHaveTextContent('Sync paused: sign in');
    expect(screen.getByRole('button', { name: 'Save' })).toHaveAccessibleDescription('Sign in again to sync');
  });

  it('SHT-032: an update-required answer opens the blocking "A new version is available" dialog with Reload, and the queue is kept', async () => {
    const world = await createWorld({ minWebVersion: '9.0.0' });
    await world.adapter.enqueueCommand(queueEntry('00000000-0000-7000-8000-0000000000e1', userId));
    await world.sdk.checkClientConfig();
    world.open('/');
    const dialog = await screen.findByRole('alertdialog', { name: 'A new version is available' });
    expect(within(dialog).getByRole('button', { name: 'Reload' })).toBeInTheDocument();
    expect(within(dialog).getByText('1 change is saved on this device and will upload after you update.')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Cancel' })).toBeNull();
    expect(await world.adapter.queue.list()).toHaveLength(1);
  });
});
