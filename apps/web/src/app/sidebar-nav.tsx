import { CalendarRange, ClipboardList, House, IndianRupee, Laptop, Menu, Settings, Users } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import {
  Button,
  Icon,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  useT,
} from '@gearlivo/ui-web';
import { createCanSee, selectSidebar } from '@gearlivo/sdk';
import type { SettingsSection, SettingsSectionId, SidebarItem, SidebarItemId } from '@gearlivo/sdk';
import { useSession } from '@gearlivo/sdk/react';
import { Link, useRouterState } from '@tanstack/react-router';
import { Logo } from './logo.tsx';

// Plan section 7, point 3: only the entries whose screens are approved and built are registered.
const registered: ReadonlySet<SidebarItemId> = new Set<SidebarItemId>(['home', 'assets', 'customers', 'settings', 'actions', 'rentals', 'finance']);
const registeredSections: ReadonlySet<SettingsSectionId> = new Set<SettingsSectionId>(['general', 'approvals', 'team', 'rates']);

interface Target {
  readonly to: '/' | '/assets' | '/settings/general' | '/actions' | '/rentals' | '/customers' | '/finance';
  readonly icon: LucideIcon;
}

const sectionTargets = { general: '/settings/general', approvals: '/settings/approvals', team: '/settings/team', rates: '/settings/rates' } as const;

function targetOf(id: SidebarItemId): Target {
  if (id === 'assets') return { to: '/assets', icon: Laptop };
  // --- actions (S2-T17) ---
  if (id === 'actions') return { to: '/actions', icon: ClipboardList };
  // --- customers (S2-T15) ---
  if (id === 'customers') return { to: '/customers', icon: Users };
  if (id === 'settings') return { to: '/settings/general', icon: Settings };
  // --- rentals (S2-T16) ---
  if (id === 'rentals') return { to: '/rentals', icon: CalendarRange };
  if (id === 'finance') return { to: '/finance', icon: IndianRupee };
  return { to: '/', icon: House };
}

function isActive(to: string, pathname: string): boolean {
  return to === '/' ? pathname === '/' : pathname === to || pathname.startsWith(`${to}/`) || (to === '/settings/general' && pathname.startsWith('/settings'));
}

function SettingsSections({ sections, pathname, rail }: { readonly sections: readonly SettingsSection[]; readonly pathname: string; readonly rail: boolean }) {
  const t = useT();
  return (
    <ul aria-label={t('shl.nav.settingsSections')} className={rail ? 'mt-2 hidden flex-col gap-2 pl-6 lg:flex' : 'mt-2 flex flex-col gap-2 pl-6'}>
      {sections.map((section) => {
        const to = sectionTargets[section.id];
        return (
          <li key={section.id}>
            <SidebarMenuButton asChild isActive={pathname === to || pathname.startsWith(`${to}/`)}>
              <Link to={to}>{t(section.labelKey)}</Link>
            </SidebarMenuButton>
          </li>
        );
      })}
    </ul>
  );
}

function NavItem({ item, pathname, rail }: { readonly item: SidebarItem; readonly pathname: string; readonly rail: boolean }) {
  const t = useT();
  const { to, icon } = targetOf(item.id);
  const label = t(item.labelKey);
  const link = (
    <SidebarMenuButton asChild isActive={isActive(to, pathname)}>
      <Link to={to} aria-label={label}>
        <Icon as={icon} size={20} />
        <span className={rail ? 'hidden lg:inline' : undefined}>{label}</span>
      </Link>
    </SidebarMenuButton>
  );
  const sections = item.sections !== undefined && item.sections.length > 0 && pathname.startsWith('/settings') ? <SettingsSections sections={item.sections} pathname={pathname} rail={rail} /> : null;
  if (!rail) {
    return (
      <SidebarMenuItem>
        {link}
        {sections}
      </SidebarMenuItem>
    );
  }
  return (
    <SidebarMenuItem>
      <Tooltip>
        <TooltipTrigger asChild>{link}</TooltipTrigger>
        <TooltipContent side="right" className="lg:hidden">
          {label}
        </TooltipContent>
      </Tooltip>
      {sections}
    </SidebarMenuItem>
  );
}

function NavGroups({ rail }: { readonly rail: boolean }) {
  const { role } = useSession();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const sidebar = selectSidebar(createCanSee(role), registered, registeredSections);
  return (
    <SidebarContent>
      {sidebar.groups.map((group) => (
        <SidebarMenu key={group.map((item) => item.id).join()} className="border-b border-border pb-2">
          {group.map((item) => (
            <NavItem key={item.id} item={item} pathname={pathname} rail={rail} />
          ))}
        </SidebarMenu>
      ))}
      <SidebarMenu className="mt-auto">
        {sidebar.pinned.map((item) => (
          <NavItem key={item.id} item={item} pathname={pathname} rail={rail} />
        ))}
      </SidebarMenu>
    </SidebarContent>
  );
}

// SHL-015 and SHL-065: 240 px from lg, a 56 px icon rail from md with a named, tooltipped item each, and a drawer below md.
export function SidebarNav({ orgName }: { readonly orgName: string }) {
  const t = useT();
  return (
    <Sidebar aria-label={t('shl.nav.primary')} className="hidden md:flex md:w-14 lg:w-60">
      <SidebarHeader>
        <Logo variant="horizontal" className="hidden h-5 w-auto lg:block" />
        <Logo variant="mark" className="h-6 w-auto lg:hidden" decorative />
        <p className="hidden truncate text-caption text-muted-foreground lg:block">{orgName}</p>
      </SidebarHeader>
      <NavGroups rail />
    </Sidebar>
  );
}

export function NavDrawer({ orgName }: { readonly orgName: string }) {
  const t = useT();
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="md:hidden" aria-label={t('shl.nav.menu')}>
          <Icon as={Menu} size={20} />
        </Button>
      </SheetTrigger>
      <SheetContent side="left">
        <SheetTitle>{t('shl.nav.primary')}</SheetTitle>
        <SheetDescription>{orgName}</SheetDescription>
        <nav aria-label={t('shl.nav.primary')}>
          <NavGroups rail={false} />
        </nav>
      </SheetContent>
    </Sheet>
  );
}
