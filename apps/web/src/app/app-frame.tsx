import { Outlet } from '@tanstack/react-router';
import { SidebarProvider } from '@gearlivo/ui-web';
import { Logo } from './logo.tsx';
import { NavDrawer, SidebarNav } from './sidebar-nav.tsx';
import { StatusBanner } from './status-banner.tsx';
import { SyncIndicator } from './sync-indicator.tsx';
import { UserMenu } from './user-menu.tsx';

export interface FrameIdentity {
  readonly name: string;
  readonly email: string;
  readonly orgName: string;
}

// SHL-S03 and SHL-066: the frame (slot, sidebar, top bar, banner) stays mounted; only <Outlet /> inside main changes.
export function AppFrame({ identity }: { readonly identity: FrameIdentity }) {
  return (
    <SidebarProvider>
      <div className="flex h-dvh flex-col">
        <div data-support-session-slot="" />
        <div className="flex min-h-0 flex-1">
          <SidebarNav orgName={identity.orgName} />
          <div className="flex min-w-0 flex-1 flex-col">
            <header className="flex items-center gap-2 border-b border-border p-2">
              <NavDrawer orgName={identity.orgName} />
              <Logo variant="mark" className="h-6 w-auto md:hidden" decorative />
              <div className="flex-1" />
              <SyncIndicator />
              <UserMenu name={identity.name} />
            </header>
            <StatusBanner email={identity.email} />
            <main id="main" tabIndex={-1} className="min-h-0 flex-1 overflow-auto p-4 outline-none md:p-6">
              <div className="mx-auto flex w-full max-w-list flex-col gap-4 2xl:max-w-[1440px]">
                <Outlet />
              </div>
            </main>
          </div>
        </div>
      </div>
    </SidebarProvider>
  );
}
