import { createRouter } from '@tanstack/react-router';
import type { RouterHistory } from '@tanstack/react-router';
import { routeTree } from '../routeTree.gen.ts';
import type { AppContext } from './app-context.ts';
import { NotAvailable, RouteError } from './not-available.tsx';
import { createElement } from 'react';

// SHL-031: every route without its own boundary gets the per-route one, so a throwing screen leaves the frame standing.
export function createAppRouter(context: AppContext, history?: RouterHistory) {
  return createRouter({
    routeTree,
    context,
    ...(history === undefined ? {} : { history }),
    defaultErrorComponent: RouteError,
    defaultNotFoundComponent: () => createElement(NotAvailable, { variant: '404' }),
    defaultPendingMs: 500,
  });
}

export type AppRouter = ReturnType<typeof createAppRouter>;

declare module '@tanstack/react-router' {
  interface Register {
    router: AppRouter;
  }
}
