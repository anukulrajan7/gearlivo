import { createI18n } from '@gearlivo/i18n';
import { createWebSdk } from '@gearlivo/sdk/web';
import { RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createIdentity } from './app/app-context.ts';
import { readEnv } from './app/env.ts';
import { AppProviders } from './app/providers.tsx';
import { createAppRouter } from './app/router.ts';
import './styles.css';

// DST-077: a dev server (never a production build) renders the pseudo-locale when the page URL has ?lng=en-XA.
function startLocale(): 'en-IN' | 'en-XA' {
  return import.meta.env.DEV && new URLSearchParams(window.location.search).get('lng') === 'en-XA' ? 'en-XA' : 'en-IN';
}

// Plan section 7, point 13 (SHL-059): office web is English only, so the Hindi flag stays off.
async function bootstrap(): Promise<void> {
  const container = document.getElementById('root');
  if (!container) throw new Error('index.html has no #root element');
  const env = readEnv();
  const i18n = await createI18n({ locale: startLocale(), hindiEnabled: false });
  const sdk = await createWebSdk({
    apiBaseUrl: env.apiBaseUrl,
    powerSyncUrl: env.powerSyncUrl,
    appVersion: env.appVersion,
    onRemoteWipe: () => {
      window.location.assign('/sign-in');
    },
  });
  await sdk.start();
  void sdk.checkClientConfig();
  const router = createAppRouter({ sdk, i18n, identity: createIdentity(sdk) });
  createRoot(container).render(
    <StrictMode>
      <AppProviders sdk={sdk} i18n={i18n}>
        <RouterProvider router={router} />
      </AppProviders>
    </StrictMode>,
  );
}

void bootstrap();
