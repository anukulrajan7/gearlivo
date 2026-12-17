import { useT } from '@gearlivo/ui-web';
import { useRouterState } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';

// SHL-047: when the route changes, set document.title, move focus to the h1 and say the page name in a polite live region.
// The first load only sets the title: moving focus there would take the skip link away from the first Tab (SHL-045).
export function RouteAnnouncer() {
  const t = useT();
  const pathname = useRouterState({ select: (state) => state.resolvedLocation?.pathname });
  const idle = useRouterState({ select: (state) => state.status === 'idle' });
  const announced = useRef<string | undefined>(undefined);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (pathname === undefined || !idle || announced.current === pathname) return;
    const first = announced.current === undefined;
    announced.current = pathname;
    const heading = document.querySelector<HTMLElement>('main h1') ?? document.querySelector<HTMLElement>('h1');
    if (heading === null) return;
    const title = t('shl.title.page', { page: heading.textContent });
    document.title = title;
    if (first) return;
    heading.setAttribute('tabindex', '-1');
    heading.focus();
    setMessage(title);
  }, [pathname, idle, t]);

  return (
    <div role="status" aria-live="polite" data-route-announcer="" className="sr-only">
      {message}
    </div>
  );
}

export function SkipLink() {
  const t = useT();
  return (
    <a
      href="#main"
      onClick={(event) => {
        event.preventDefault();
        document.getElementById('main')?.focus();
      }}
      className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-sm focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
    >
      {t('shl.nav.skip')}
    </a>
  );
}
