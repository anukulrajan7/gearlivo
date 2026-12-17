import { createRouter, parseSearchWith, stringifySearchWith } from '@tanstack/react-router';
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
    // No JSON quoting in the URL: a typed serial stays as typed (q=499, not q="499"). A screen's validateSearch reads the values as text.
    parseSearch: parseSearchWith((value) => value),
    stringifySearch: stringifySearchWith(JSON.stringify),
  });
}

export type AppRouter = ReturnType<typeof createAppRouter>;

declare module '@tanstack/react-router' {
  interface Register {
    router: AppRouter;
  }
}
