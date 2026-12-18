import { createI18n } from '@gearlivo/i18n';
import type { ShippedLocale } from '@gearlivo/i18n';
import { createLinkClient } from '@gearlivo/sdk/link';
import { createRoot } from 'react-dom/client';
import { readEnv } from './app/env.ts';
import { takeLinkToken, termsVersionInPath } from './app/link-token.ts';
import { LinkApp } from './routes/link/-link-app.tsx';
import { LinkTerms } from './routes/link/-link-terms.tsx';
import './styles.css';

function startLocale(): ShippedLocale {
  const preferred = globalThis.navigator.languages.length > 0 ? globalThis.navigator.languages : [globalThis.navigator.language];
  return preferred.some((tag) => tag.toLowerCase().startsWith('hi')) ? 'hi-IN' : 'en-IN';
}

// SHL-035: a separate entry with no SDK sync, no local database and no staff code. The token is read once from the path, kept in memory, and the address bar
// goes to /l so it is not in history, a screenshot or a copied address (LNK-001, LNK-033). Nothing here writes the token to storage or the console.
async function bootstrap(): Promise<void> {
  const container = document.getElementById('root');
  if (!container) throw new Error('link.html has no #root element');
  const termsVersion = termsVersionInPath(globalThis.location);
  const token = termsVersion === undefined ? takeLinkToken(globalThis.location, globalThis.history) : undefined;
  const i18n = await createI18n({ locale: startLocale(), hindiEnabled: true });
  await i18n.enterRoute(['lnk', 'gp']);
  document.documentElement.lang = i18n.locale.slice(0, 2);
  if (termsVersion !== undefined) {
    createRoot(container).render(<LinkTerms i18n={i18n} version={termsVersion} />);
    return;
  }
  const client = createLinkClient({ baseUrl: readEnv().apiBaseUrl });
  createRoot(container).render(
    <LinkApp
      client={client}
      i18n={i18n}
      token={token ?? ''}
      onLocaleChange={(locale) => {
        document.documentElement.lang = locale.slice(0, 2);
      }}
    />,
  );
}

void bootstrap();
