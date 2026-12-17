import { Outlet, createRootRouteWithContext } from '@tanstack/react-router';
import type { AppContext } from '../app/app-context.ts';
import { RootError } from '../app/not-available.tsx';
import { RouteAnnouncer, SkipLink } from '../app/route-announcer.tsx';
import { UpdateRequiredDialog } from '../app/status-banner.tsx';

function RootLayout() {
  return (
    <>
      <SkipLink />
      <RouteAnnouncer />
      <UpdateRequiredDialog />
      <Outlet />
    </>
  );
}

export const Route = createRootRouteWithContext<AppContext>()({ component: RootLayout, errorComponent: RootError });
