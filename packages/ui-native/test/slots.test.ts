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
      const parts = [...Object.keys(component), ...Object.keys(manifest.slotProps)].sort();
      expect({ composite: manifest.composite, slots: [...manifest.slots].sort() }).toEqual({ composite: manifest.composite, slots: parts });
      expect(manifest.platform).toBe('mobile');
    }
  });

  it('DST-090: PrimaryActionBar has the Status slot and OfflineBanner lists its compact variant', () => {
    const bar = compositeRegistry.find((entry) => entry.manifest.composite === 'PrimaryActionBar');
    expect(bar?.manifest.slots).toContain('Status');
    const banner = compositeRegistry.find((entry) => entry.manifest.composite === 'OfflineBanner');
    expect(banner?.manifest.variants).toContain('compact');
  });

  it('DS-019: manifests use the same names as the spec slot lists', () => {
    const find = (name: string) => compositeRegistry.find((entry) => entry.manifest.composite === name)?.manifest.slots;
    expect(find('StatusChip')).toEqual(['Icon', 'Label', 'Detail', 'Action']);
    expect(find('EmptyState')).toEqual(['Icon', 'Title', 'Body', 'Action']);
    expect(find('ErrorState')).toEqual(['Icon', 'Title', 'Body', 'Action', 'Code']);
    expect(find('ConfirmDangerous')).toEqual(['Title', 'Consequence', 'Confirm', 'Cancel']);
    expect(find('RecordList')).toEqual(['Item', 'Header', 'Footer', 'Empty', 'SectionHeader']);
  });
});
