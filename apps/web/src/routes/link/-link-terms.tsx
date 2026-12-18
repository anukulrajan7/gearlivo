import { termsTemplateFor } from '@gearlivo/sdk/link';
import type { I18n, ShippedLocale } from '@gearlivo/i18n';
import { Card, UiProvider, useT } from '@gearlivo/ui-web';
import { useState } from 'react';
import { LinkShell } from './-link-shell.tsx';

const termsTimeZone = 'Asia/Kolkata';

export interface LinkTermsProps {
  readonly i18n: I18n;
  readonly version: string;
}

// GP-052: the text of the terms version shown on the acknowledgement page. The placeholders stay as written: this page has no customer or rental in it.
export function LinkTerms({ i18n, version }: LinkTermsProps) {
  const [locale, setLocale] = useState<ShippedLocale>(i18n.locale === 'hi-IN' ? 'hi-IN' : 'en-IN');
  return (
    <UiProvider i18n={i18n} orgTimeZone={termsTimeZone}>
      <TermsBody
        version={version}
        locale={locale}
        onLocale={(next) => {
          void i18n.setLocale(next).then(() => {
            setLocale(next);
            document.documentElement.lang = next.slice(0, 2);
          });
        }}
      />
    </UiProvider>
  );
}

function TermsBody({ version, locale, onLocale }: { readonly version: string; readonly locale: ShippedLocale; readonly onLocale: (locale: ShippedLocale) => void }) {
  const t = useT();
  const template = termsTemplateFor(version);
  return (
    <LinkShell title={t('gp.terms.title')} locale={locale} onLocale={onLocale}>
      <Card data-link-state="terms">
        <p className="text-label">{t('gp.ack.terms', { version })}</p>
        {template === undefined ? (
          <p className="text-body">{t('gp.terms.unavailable')}</p>
        ) : (
          template.clauses.map((clause) => (
            <section key={clause.heading} className="flex flex-col gap-2">
              <h2 className="text-label">{clause.heading}</h2>
              <p className="text-body">{clause.body}</p>
            </section>
          ))
        )}
      </Card>
    </LinkShell>
  );
}
