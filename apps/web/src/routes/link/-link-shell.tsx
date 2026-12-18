import { Button, useT } from '@gearlivo/ui-web';
import { LOCALE_LABELS } from '@gearlivo/i18n';
import type { ShippedLocale } from '@gearlivo/i18n';
import type { ReactNode } from 'react';

export interface LinkShellProps {
  readonly orgName?: string | undefined;
  readonly title: string;
  readonly locale: ShippedLocale;
  readonly onLocale: (locale: ShippedLocale) => void;
  readonly children: ReactNode;
}

const locales: readonly ShippedLocale[] = ['en-IN', 'hi-IN'];

// SHL-036: the header names only the operator and the purpose, with the language switch. No navigation, no product logo.
export function LinkShell({ orgName, title, locale, onLocale, children }: LinkShellProps) {
  const t = useT();
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 p-4">
      <header className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-label">{orgName}</p>
          <nav aria-label={t('shl.locale.label')} className="flex gap-2">
            {locales.map((candidate) => (
              <Button
                key={candidate}
                size="sm"
                variant={candidate === locale ? 'secondary' : 'ghost'}
                aria-pressed={candidate === locale}
                lang={candidate.slice(0, 2)}
                onClick={() => {
                  onLocale(candidate);
                }}
              >
                {LOCALE_LABELS[candidate]}
              </Button>
            ))}
          </nav>
        </div>
        <h1 className="text-title-page">{title}</h1>
      </header>
      <main id="main" tabIndex={-1} className="flex flex-1 flex-col gap-4 outline-none">
        {children}
      </main>
      <footer className="text-caption text-muted-foreground">{t('shl.link.footer.powered')}</footer>
    </div>
  );
}
