import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROLES } from '@gearlivo/domain';
import { describe, expect, it } from 'vitest';
import { canSeeEntry } from '../../src/core/can.ts';
import { selectBanner } from '../../src/core/selectors/banner.selector.ts';
import { selectMoreBadge } from '../../src/core/selectors/more-badge.selector.ts';
import { selectOutbox } from '../../src/core/selectors/outbox.selector.ts';
import { selectSidebar } from '../../src/core/selectors/sidebar.selector.ts';
import { selectMobilePill, selectWebIndicator } from '../../src/core/selectors/sync-indicator.selector.ts';
import type { IndicatorInput } from '../../src/core/selectors/sync-indicator.selector.ts';
import { selectMobileTabs } from '../../src/core/selectors/tabs.selector.ts';
import { selectUnitCard } from '../../src/core/selectors/unit-card.selector.ts';
import type { QueueRow } from '../../src/core/sync-adapter.ts';

const localeDir = join(import.meta.dirname, '../../../i18n/locales/en-IN');

function catalogue(): ReadonlySet<string> {
  const keys = new Set<string>();
  for (const file of readdirSync(localeDir).filter((name) => name.endsWith('.json') && !name.startsWith('_'))) {
    const json = JSON.parse(readFileSync(join(localeDir, file), 'utf8')) as Record<string, string>;
    for (const key of Object.keys(json)) keys.add(key);
  }
  return keys;
}

function returnedKeys(): string[] {
  const keys: string[] = [];
  const base: IndicatorInput = { connected: true, syncing: false, uploading: false, queued: 0, rejected: 0, held: 0, authState: 'signed-in' };
  const inputs: IndicatorInput[] = [
    base,
    { ...base, syncing: true },
    { ...base, connected: false },
    { ...base, queued: 2 },
    { ...base, queued: 2, uploading: true },
    { ...base, rejected: 1 },
    { ...base, authState: 'reauth-required' },
    { ...base, connected: false, held: 1 },
  ];
  for (const input of inputs) keys.push(selectWebIndicator(input).labelKey, selectMobilePill(input).labelKey);
  for (const role of ROLES) {
    const canSee = (permission: Parameters<typeof canSeeEntry>[1]): boolean => canSeeEntry(role, permission);
    keys.push(...selectMobileTabs(canSee).map((tab) => tab.labelKey));
    const sidebar = selectSidebar(canSee);
    keys.push(...[...sidebar.groups.flat(), ...sidebar.pinned].flatMap((item) => [item.labelKey, ...(item.sections ?? []).map((section) => section.labelKey)]));
  }
  for (const banner of [
    selectBanner({ updateRequired: true, reauth: false, offline: false, held: 0 }),
    selectBanner({ updateRequired: false, reauth: true, offline: false, held: 0 }),
    selectBanner({ updateRequired: false, reauth: false, offline: true, held: 0 }),
    selectBanner({ updateRequired: false, reauth: false, offline: false, held: 2 }),
  ]) if (banner) keys.push(banner.labelKey);
  const badge = selectMoreBadge(3);
  if (badge) keys.push(badge.labelKey);
  const row = (commandId: string, status: QueueRow['status']): QueueRow => ({
    commandId,
    orgId: undefined,
    actorId: 'a',
    deviceId: 'd',
    type: 'test.effect.offline',
    schemaVersion: 1,
    payload: {},
    payloadHash: 'h',
    clientCreatedAt: '2026-12-12T10:00:00.000Z',
    createdOffsetMs: null,
    seq: 1,
    status,
    committed: false,
    result: null,
    problem: null,
    attempts: 0,
  });
  const outbox = selectOutbox([row('q', 'queued'), row('r', 'rejected')], { nowMs: 0, offsetMs: undefined, actorId: 'a' });
  keys.push(...outbox.sections.map((section) => section.titleKey));
  keys.push(selectUnitCard({ asset: {}, modelName: 'm', custodian: { type: null, ref: null } }).noJobKey);
  return keys;
}

describe('i18n keys the SDK returns', () => {
  it('SHT-082: every key a selector can return exists in the en-IN catalogue', () => {
    const known = catalogue();
    const keys = returnedKeys();
    expect(keys.length).toBeGreaterThan(20);
    expect(keys.filter((key) => !known.has(key))).toEqual([]);
  });
});
