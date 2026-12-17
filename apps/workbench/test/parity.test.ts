import { describe, expect, it } from 'vitest';
import { compareManifests } from '../parity/compare.ts';
import type { Allowlist, Manifest } from '../parity/compare.ts';
import { loadAllowlist, loadManifests } from '../parity/load.ts';

const none: Allowlist = { webOnly: {}, nativeOnly: {}, variantDifferences: [] };

function manifest(composite: string, slots: string[], variants: Record<string, string[]> = {}): Manifest {
  return { composite, platforms: ['web', 'mobile'], slots, variants };
}

describe('DST-090: parity between the ui-web and ui-native slot manifests', () => {
  it('the real manifests match, apart from the documented allowlist', () => {
    expect(compareManifests(loadManifests('ui-web'), loadManifests('ui-native'), loadAllowlist())).toEqual([]);
  });

  it('a planted slot drift fails', () => {
    const web = [manifest('EmptyState', ['Icon', 'Title', 'Body', 'Action'])];
    const native = [manifest('EmptyState', ['Icon', 'Title', 'Body'])];
    expect(compareManifests(web, native, none)).toEqual(['EmptyState: slot Action is in ui-web but not in ui-native']);
  });

  it('a planted variant drift fails', () => {
    const web = [manifest('ErrorState', ['Icon'], { variant: ['page', 'inline'] })];
    const native = [manifest('ErrorState', ['Icon'], { variant: ['page'] })];
    expect(compareManifests(web, native, none)).toEqual(['ErrorState.variant: values only in ui-web are [inline], allowlist says []']);
  });

  it('a composite on one platform only must be allowlisted, and a stale allowlist entry fails', () => {
    const web = [manifest('DataTable', ['Row'])];
    expect(compareManifests(web, [], none)).toEqual(['DataTable: exists in ui-web only and is not in allowlist.webOnly']);
    expect(compareManifests(web, [], { ...none, webOnly: { DataTable: 'web only' } })).toEqual([]);
    expect(compareManifests(web, web, { ...none, webOnly: { DataTable: 'web only' } })).toEqual(['DataTable: allowlist.webOnly is stale (ui-native now has it)']);
  });

  it('PrimaryActionBar.Status and RecordHeader.Proof, .Presence, .Breadcrumb exist on every platform that has the composite', () => {
    const bar = manifest('PrimaryActionBar', ['Primary']);
    expect(compareManifests([bar], [bar], none)).toEqual(['PrimaryActionBar: DST-090 requires slot Status on ui-web', 'PrimaryActionBar: DST-090 requires slot Status on ui-native']);
  });

  it('an allowed variant difference passes only while it is real', () => {
    const web = [manifest('OfflineBanner', ['Message'], { variant: ['app', 'inline'] })];
    const native = [manifest('OfflineBanner', ['Message'], { variant: ['app', 'inline', 'compact'] })];
    const allow: Allowlist = { ...none, variantDifferences: [{ composite: 'OfflineBanner', axis: 'variant', nativeOnly: ['compact'], reason: 'phone banner' }] };
    expect(compareManifests(web, native, allow)).toEqual([]);
    expect(compareManifests(web, web, allow)).toEqual([
      'OfflineBanner.variant: values only in ui-native are [], allowlist says [compact]',
    ]);
  });
});
