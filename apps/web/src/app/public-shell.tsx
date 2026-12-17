import type { ReactNode } from 'react';
import { Logo } from './logo.tsx';

// DS-073: the stacked lockup, 48 px high, above the card on the pages that have no sidebar.
export function PublicShell({ children }: { readonly children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center gap-6 p-6">
      <Logo variant="stacked" className="h-12 w-auto" />
      <main id="main" tabIndex={-1} className="flex w-full max-w-md flex-col gap-4 outline-none">
        {children}
      </main>
    </div>
  );
}
