import { Button, ErrorState, useT } from '@gearlivo/ui-web';
import { Link, useRouter } from '@tanstack/react-router';
import type { ErrorComponentProps } from '@tanstack/react-router';
import { useState } from 'react';
import { isForbidden } from './errors.ts';

// SHL-S09 and SHL-030: one layout for both variants, neutral words, no record type and no identifier.
export function NotAvailable({ variant }: { readonly variant: '403' | '404' }) {
  const t = useT();
  return (
    <div className="mx-auto max-w-read p-6">
      <ErrorState>
        <h1 className="text-title-card">{t(variant === '403' ? 'shl.notAvailable.403' : 'shl.notAvailable.404')}</h1>
        <ErrorState.Body>{t('shl.notAvailable.body')}</ErrorState.Body>
        <ErrorState.Action>
          <Button asChild>
            <Link to="/">{t('shl.notAvailable.home')}</Link>
          </Button>
        </ErrorState.Action>
      </ErrorState>
    </div>
  );
}

function newReference(): string {
  return globalThis.crypto.randomUUID().slice(0, 8);
}

// SHL-S10 and SHL-031: no stack, no query text, no personal data. The reference lets support find the log line.
export function ErrorBoundaryView({ onRetry, home }: { readonly onRetry: () => void; readonly home: 'link' | 'anchor' }) {
  const t = useT();
  const [reference] = useState(newReference);
  return (
    <div className="mx-auto max-w-read p-6">
      <ErrorState code={t('shl.error.reference', { id: reference })}>
        <h1 className="text-title-card">{t('shl.error.title')}</h1>
        <ErrorState.Body>{t('shl.error.generic')}</ErrorState.Body>
      </ErrorState>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button onClick={onRetry} autoFocus>
          {t('shl.error.retry')}
        </Button>
        <Button variant="outline" asChild>
          {home === 'link' ? <Link to="/">{t('shl.notAvailable.home')}</Link> : <a href="/">{t('shl.notAvailable.home')}</a>}
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            void globalThis.navigator.clipboard.writeText(reference);
          }}
        >
          {t('shl.error.copyReference')}
        </Button>
      </div>
    </div>
  );
}

export function RouteError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  if (isForbidden(error)) return <NotAvailable variant="403" />;
  return (
    <ErrorBoundaryView
      home="link"
      onRetry={() => {
        reset();
        void router.invalidate();
      }}
    />
  );
}

export function RootError({ reset }: ErrorComponentProps) {
  return (
    <main id="main" tabIndex={-1} className="outline-none">
      <ErrorBoundaryView home="anchor" onRetry={reset} />
    </main>
  );
}
