import type { CanSee } from '../can.ts';
import { memoizeByKey } from '../memoize.ts';

export type MobileTabId = 'today' | 'due' | 'more';

export interface MobileTab {
  readonly id: MobileTabId;
  readonly labelKey: string;
}

const today: MobileTab = { id: 'today', labelKey: 'shl.tab.today' };
const due: MobileTab = { id: 'due', labelKey: 'shl.tab.due' };
const more: MobileTab = { id: 'more', labelKey: 'shl.tab.more' };

const withDue: readonly MobileTab[] = [today, due, more];
const withoutDue: readonly MobileTab[] = [today, more];

// SHL-001, SHL-002: Today and More for everyone; Due only with rental.read. Assets, Rentals and Actions are v1.x.
export const selectMobileTabs: (canSee: CanSee) => readonly MobileTab[] = memoizeByKey(
  (canSee: CanSee) => String(canSee('rental.read')),
  (canSee: CanSee) => (canSee('rental.read') ? withDue : withoutDue),
);
