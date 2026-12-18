import type { CanSee, PermissionKey } from '../can.ts';

export type SidebarItemId = 'home' | 'assets' | 'rentals' | 'actions' | 'customers' | 'vendors' | 'finance' | 'reports' | 'settings';

export type SettingsSectionId = 'general' | 'approvals' | 'team' | 'rates';

export interface SettingsSection {
  readonly id: SettingsSectionId;
  readonly labelKey: string;
}

export interface SidebarItem {
  readonly id: SidebarItemId;
  readonly labelKey: string;
  // Settings only: the sections the role may open (WSP-S06, WSP-S09, WSP-S10). Not extra top-level items, so the 9/7/4/3 count of SHT-013 holds.
  readonly sections?: readonly SettingsSection[];
}

export interface Sidebar {
  // Visual groups, separated by spacing and a hairline. A group with no visible item is dropped (SHL-012).
  readonly groups: readonly (readonly SidebarItem[])[];
  readonly pinned: readonly SidebarItem[];
}

interface Entry {
  readonly id: SidebarItemId;
  readonly gate: PermissionKey | undefined;
}

const groupsDef: readonly (readonly Entry[])[] = [
  [{ id: 'home', gate: undefined }],
  [
    { id: 'assets', gate: 'asset.read' },
    { id: 'rentals', gate: 'rental.read' },
    { id: 'actions', gate: 'action.read' },
  ],
  [
    { id: 'customers', gate: 'customer.read' },
    { id: 'vendors', gate: 'vendor.read' },
    { id: 'finance', gate: 'finance.read' },
    { id: 'reports', gate: 'report.read' },
  ],
];

const settings: Entry = { id: 'settings', gate: 'org.settings.manage' };

interface SectionEntry {
  readonly id: SettingsSectionId;
  readonly labelKey: string;
  readonly gate: PermissionKey;
}

const sectionsDef: readonly SectionEntry[] = [
  { id: 'general', labelKey: 'shl.nav.settingsGeneral', gate: 'org.settings.manage' },
  { id: 'approvals', labelKey: 'shl.nav.settingsApprovals', gate: 'approvalPolicy.manage' },
  { id: 'team', labelKey: 'shl.nav.settingsTeam', gate: 'member.manage' },
  // --- rates (S2-T16) ---
  { id: 'rates', labelKey: 'shl.nav.settingsRates', gate: 'pricePolicy.manage' },
];

function item(entry: Entry): SidebarItem {
  return { id: entry.id, labelKey: `shl.nav.${entry.id}` };
}

const cache = new Map<string, Sidebar>();

// `routes` limits the list to items whose route exists in the build (plan section 7, point 3).
// `sections` does the same for the Settings sections.
export function selectSidebar(canSee: CanSee, routes?: ReadonlySet<SidebarItemId>, sections?: ReadonlySet<SettingsSectionId>): Sidebar {
  const visible = (entry: Entry): boolean => (routes === undefined || routes.has(entry.id)) && (entry.gate === undefined || canSee(entry.gate));
  const groups = groupsDef.map((group) => group.filter(visible).map(item)).filter((group) => group.length > 0);
  const settingsSections = sectionsDef.filter((entry) => (sections === undefined || sections.has(entry.id)) && canSee(entry.gate)).map(({ id, labelKey }) => ({ id, labelKey }));
  const pinned = visible(settings) ? [{ ...item(settings), sections: settingsSections }] : [];
  const key = `${groups.map((g) => g.map((i) => i.id).join(',')).join('|')}#${pinned.map((i) => i.id).join(',')}#${settingsSections.map((s) => s.id).join(',')}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const sidebar: Sidebar = { groups, pinned };
  cache.set(key, sidebar);
  return sidebar;
}
