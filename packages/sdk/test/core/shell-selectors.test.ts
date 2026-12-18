import { ROLES } from '@gearlivo/domain';
import type { PermissionKey, Role } from '@gearlivo/domain';
import { describe, expect, it } from 'vitest';
import { canSeeEntry } from '../../src/core/can.ts';
import { selectBanner } from '../../src/core/selectors/banner.selector.ts';
import { selectMoreBadge } from '../../src/core/selectors/more-badge.selector.ts';
import { selectSidebar } from '../../src/core/selectors/sidebar.selector.ts';
import { selectMobilePill, selectWebIndicator } from '../../src/core/selectors/sync-indicator.selector.ts';
import type { IndicatorInput } from '../../src/core/selectors/sync-indicator.selector.ts';
import { selectMobileTabs } from '../../src/core/selectors/tabs.selector.ts';

function canSeeFor(role: Role): (permission: PermissionKey) => boolean {
  return (permission) => canSeeEntry(role, permission);
}

describe('shell selectors', () => {
  it('SHT-002: the mobile tab list equals the matrix for each role (owner 3, operations 3, warehouse 3, technician 2)', () => {
    const counts = Object.fromEntries(ROLES.map((role) => [role, selectMobileTabs(canSeeFor(role)).map((t) => t.id)]));
    expect(counts).toEqual({
      owner: ['today', 'due', 'more'],
      operations: ['today', 'due', 'more'],
      warehouse: ['today', 'due', 'more'],
      technician: ['today', 'more'],
    });
  });

  it('SHT-013: the sidebar shows 9, 7, 4 and 3 items for owner, operations, warehouse and technician, in order', () => {
    const ids = (role: Role) => {
      const sidebar = selectSidebar(canSeeFor(role));
      return [...sidebar.groups.flat(), ...sidebar.pinned].map((i) => i.id);
    };
    expect(ids('owner')).toEqual(['home', 'assets', 'rentals', 'actions', 'customers', 'vendors', 'finance', 'reports', 'settings']);
    expect(ids('operations')).toEqual(['home', 'assets', 'rentals', 'actions', 'customers', 'vendors', 'reports']);
    expect(ids('warehouse')).toEqual(['home', 'assets', 'rentals', 'actions']);
    expect(ids('technician')).toEqual(['home', 'assets', 'actions']);
  });

  it('SHT-013: groups collapse when empty and Settings is pinned apart', () => {
    const warehouse = selectSidebar(canSeeFor('warehouse'));
    expect(warehouse.groups.map((g) => g.map((i) => i.id))).toEqual([['home'], ['assets', 'rentals', 'actions']]);
    expect(warehouse.pinned).toEqual([]);
    expect(selectSidebar(canSeeFor('owner')).pinned.map((i) => i.id)).toEqual(['settings']);
  });

  it('WSP-S09, WSP-S10: Settings carries its General, Approvals, Team and Rates sections for the owner only, without adding a top-level item', () => {
    const pinned = selectSidebar(canSeeFor('owner')).pinned[0];
    expect(pinned?.sections?.map((section) => section.id)).toEqual(['general', 'approvals', 'team', 'rates']);
    expect(pinned?.sections?.map((section) => section.labelKey)).toEqual(['shl.nav.settingsGeneral', 'shl.nav.settingsApprovals', 'shl.nav.settingsTeam', 'shl.nav.settingsRates']);
    for (const role of ['operations', 'warehouse', 'technician'] as const) expect(selectSidebar(canSeeFor(role)).pinned).toEqual([]);
  });

  it('WSP-S09, WSP-S10: a section list limits Settings to the sections built in this release', () => {
    const slice = selectSidebar(canSeeFor('owner'), undefined, new Set(['general']));
    expect(slice.pinned[0]?.sections?.map((section) => section.id)).toEqual(['general']);
  });

  it('SHT-013: only items whose route exists are shown when a route set is given', () => {
    const slice = selectSidebar(canSeeFor('owner'), new Set(['home', 'assets', 'settings']));
    expect(slice.groups.flat().map((i) => i.id)).toEqual(['home', 'assets']);
    expect(slice.pinned.map((i) => i.id)).toEqual(['settings']);
  });

  it('SHT-012: the More badge returns count 3 as text with a label that carries the count, and nothing for none', () => {
    const badge = selectMoreBadge(3);
    expect(badge).toEqual({ count: 3, text: '3', labelKey: 'shl.tab.more.a11y', labelParams: { count: 3 } });
    expect(selectMoreBadge(0)).toBeUndefined();
  });
});

const base: IndicatorInput = { connected: true, syncing: false, uploading: false, queued: 0, rejected: 0, held: 0, authState: 'signed-in' };

describe('sync indicator selectors', () => {
  it('SHT-027: the web indicator returns exactly one state, each with icon and text', () => {
    const cases: [Partial<IndicatorInput>, string][] = [
      [{}, 'synced'],
      [{ syncing: true }, 'syncing'],
      [{ connected: false }, 'offline'],
      [{ queued: 2 }, 'unsynced'],
      [{ rejected: 1 }, 'unsynced'],
      [{ held: 1 }, 'unsynced'],
      [{ authState: 'reauth-required' }, 'sync-paused'],
      [{ authState: 'reauth-required', connected: false, queued: 3 }, 'sync-paused'],
      [{ connected: false, queued: 3 }, 'unsynced'],
    ];
    for (const [patch, expected] of cases) {
      const state = selectWebIndicator({ ...base, ...patch });
      expect(state.state).toBe(expected);
      expect(state.icon.length).toBeGreaterThan(0);
      expect(state.labelKey.length).toBeGreaterThan(0);
    }
    expect(selectWebIndicator({ ...base, queued: 2, rejected: 1 }).count).toBe(3);
  });

  it('SHT-082: the mobile pill returns exactly one state and "N not accepted" wins', () => {
    const cases: [Partial<IndicatorInput>, string][] = [
      [{}, 'all-synced'],
      [{ queued: 2, uploading: true }, 'sending'],
      [{ queued: 2 }, 'waiting'],
      [{ queued: 2, connected: false }, 'waiting'],
      [{ connected: false }, 'offline'],
      [{ authState: 'reauth-required', queued: 1 }, 'sign-in'],
      [{ rejected: 1, queued: 2, authState: 'reauth-required', connected: false }, 'not-accepted'],
    ];
    for (const [patch, expected] of cases) {
      const pill = selectMobilePill({ ...base, ...patch });
      expect(pill.state).toBe(expected);
      expect(pill.icon.length).toBeGreaterThan(0);
      expect(pill.labelKey.length).toBeGreaterThan(0);
      expect(pill.opens).toBe('waiting-to-send');
    }
    expect(selectMobilePill({ ...base, rejected: 2, queued: 1 }).count).toBe(2);
    expect(selectMobilePill({ ...base, queued: 4 }).count).toBe(4);
  });
});

describe('banner priority', () => {
  it('SHT-080: one banner at a time by priority update > re-auth > offline > held, never stacked', () => {
    const none = { updateRequired: false, reauth: false, offline: false, held: 0 };
    expect(selectBanner(none)).toBeUndefined();
    expect(selectBanner({ ...none, offline: true, held: 2 })?.kind).toBe('offline');
    expect(selectBanner({ ...none, held: 2 })?.kind).toBe('held');
    expect(selectBanner({ ...none, offline: true, updateRequired: true })?.kind).toBe('update-required');
    expect(selectBanner({ ...none, offline: true, reauth: true })?.kind).toBe('reauth');
    expect(selectBanner({ updateRequired: true, reauth: true, offline: true, held: 1 })?.kind).toBe('update-required');
    expect(selectBanner({ ...none, reauth: true, held: 1 })?.kind).toBe('reauth');
  });
});
