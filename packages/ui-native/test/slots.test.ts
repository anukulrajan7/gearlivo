import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { compositeRegistry } from '../src/composites/registry.ts';

const expectedNames = [
  'AssetCard',
  'ConfirmDangerous',
  'DisabledReason',
  'EmptyState',
  'ErrorState',
  'LoadingSkeleton',
  'LocaleSwitcher',
  'MoneyAmount',
  'OfflineBanner',
  'OrgDate',
  'OtpInput',
  'PrimaryActionBar',
  'RecordList',
  'ScanSheet',
  'StateBadge',
  'StatusChip',
];

describe('slots manifests', () => {
  it('DST-090: every slice-1 mobile composite has a slots.json that names exactly the slot parts it exports', () => {
    expect(compositeRegistry.map((entry) => entry.manifest.composite).sort()).toEqual(expectedNames);
    for (const { component, manifest } of compositeRegistry) {
      const parts = [...Object.keys(component), ...Object.keys(manifest.slotProps ?? {})].sort();
      expect({ composite: manifest.composite, slots: [...manifest.slots].sort() }).toEqual({ composite: manifest.composite, slots: parts });
      expect(manifest.platforms).toEqual(['mobile']);
    }
  });

  it('DST-090: PrimaryActionBar has the Status slot and OfflineBanner lists its compact variant', () => {
    const bar = compositeRegistry.find((entry) => entry.manifest.composite === 'PrimaryActionBar');
    expect(bar?.manifest.slots).toContain('Status');
    const banner = compositeRegistry.find((entry) => entry.manifest.composite === 'OfflineBanner');
    expect(banner?.manifest.variants['variant']).toContain('compact');
  });

  it('DS-019: manifests use the same names as the spec slot lists', () => {
    const find = (name: string) => compositeRegistry.find((entry) => entry.manifest.composite === name)?.manifest.slots;
    expect(find('StatusChip')).toEqual(['Icon', 'Label', 'Detail', 'Action']);
    expect(find('EmptyState')).toEqual(['Icon', 'Title', 'Body', 'Action']);
    expect(find('ErrorState')).toEqual(['Icon', 'Title', 'Body', 'Action', 'Code']);
    expect(find('ConfirmDangerous')).toEqual(['Title', 'Consequence', 'Confirm', 'Cancel']);
    expect(find('RecordList')).toEqual(['Item', 'Header', 'Footer', 'Empty', 'SectionHeader']);
  });

  it('DST-090: manifests share one schema with ui-web: platforms array, variants keyed by axis, slotProps optional', () => {
    const webRoot = resolve(__dirname, '../../ui-web/src/composites');
    const webFiles = readdirSync(webRoot, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => join(webRoot, entry.name, 'slots.json'));
    expect(webFiles.length).toBeGreaterThan(0);
    const web = webFiles.map((file) => JSON.parse(readFileSync(file, 'utf8')) as unknown);
    const native = compositeRegistry.map((entry) => entry.manifest as unknown);
    for (const manifest of [...web, ...native]) expectSharedShape(manifest);
    const webStatusChip = web.find((entry) => (entry as { composite: string }).composite === 'StatusChip') as { variants: object };
    const nativeStatusChip = compositeRegistry.find((entry) => entry.manifest.composite === 'StatusChip');
    expect(Object.keys(nativeStatusChip?.manifest.variants ?? {})).toEqual(Object.keys(webStatusChip.variants));
  });
});

interface UnknownManifest {
  composite: unknown;
  platforms: unknown;
  slots: unknown;
  variants: unknown;
  slotProps?: unknown;
}

function expectSharedShape(manifest: unknown) {
  const value = manifest as UnknownManifest;
  expect(typeof value.composite).toBe('string');
  expect(Array.isArray(value.platforms)).toBe(true);
  expect((value.platforms as unknown[]).length).toBeGreaterThan(0);
  for (const platform of value.platforms as unknown[]) expect(['web', 'mobile', 'link']).toContain(platform);
  expect(Array.isArray(value.slots)).toBe(true);
  for (const slot of value.slots as unknown[]) expect(typeof slot).toBe('string');
  expect(Array.isArray(value.variants)).toBe(false);
  expect(typeof value.variants).toBe('object');
  for (const axis of Object.values(value.variants as Record<string, unknown>)) {
    expect(Array.isArray(axis)).toBe(true);
    for (const option of axis as unknown[]) expect(typeof option).toBe('string');
  }
  const allowed = new Set(['composite', 'platforms', 'slots', 'variants', 'slotProps']);
  expect(Object.keys(value).filter((key) => !allowed.has(key))).toEqual([]);
  if (value.slotProps !== undefined) {
    for (const prop of Object.values(value.slotProps as Record<string, unknown>)) expect(typeof prop).toBe('string');
  }
}
