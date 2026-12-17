import type { ReactNode } from 'react';
import { Logo } from './logo.tsx';

// DS-073: the stacked lockup, 48 px high, above the card on the pages that have no sidebar. It sits in a banner landmark so no content is outside one (axe `region`).
export function PublicShell({ children }: { readonly children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center gap-6 p-6">
      <header>
        <Logo variant="stacked" className="h-12 w-auto" />
      </header>
      <main id="main" tabIndex={-1} className="flex w-full max-w-md flex-col gap-4 outline-none">
        {children}
      </main>
    </div>
  );
}
