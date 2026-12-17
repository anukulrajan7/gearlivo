import type { CanSee, PermissionKey } from '../can.ts';

export type SidebarItemId = 'home' | 'assets' | 'rentals' | 'actions' | 'customers' | 'vendors' | 'finance' | 'reports' | 'settings';

export interface SidebarItem {
  readonly id: SidebarItemId;
  readonly labelKey: string;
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

function item(entry: Entry): SidebarItem {
  return { id: entry.id, labelKey: `shl.nav.${entry.id}` };
}

const cache = new Map<string, Sidebar>();

// `routes` limits the list to items whose route exists in the build (plan section 7, point 3).
export function selectSidebar(canSee: CanSee, routes?: ReadonlySet<SidebarItemId>): Sidebar {
  const visible = (entry: Entry): boolean => (routes === undefined || routes.has(entry.id)) && (entry.gate === undefined || canSee(entry.gate));
  const groups = groupsDef.map((group) => group.filter(visible).map(item)).filter((group) => group.length > 0);
  const pinned = visible(settings) ? [item(settings)] : [];
  const key = `${groups.map((g) => g.map((i) => i.id).join(',')).join('|')}#${pinned.map((i) => i.id).join(',')}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const sidebar: Sidebar = { groups, pinned };
  cache.set(key, sidebar);
  return sidebar;
}
