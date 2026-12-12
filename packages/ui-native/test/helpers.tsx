import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { createI18n } from '@gearlivo/i18n';
import type { CatalogueLoader, Messages } from '@gearlivo/i18n';
import { CopyProvider } from '../src/copy/copy-provider.tsx';

// The package loader uses dynamic import(), which Jest's CommonJS runtime refuses. The files are the same
// catalogues, read from disk, so the tests see the real en-IN and hi-IN copy.
// The qualifier words (MoneyAmount) have no keys in the slice-1 catalogues because no screen in this slice
// shows them. They are added here so the composite is tested with real words.
const qualifierWords: Messages = {
  'common.state.qualifier.estimated': 'Estimated',
  'common.state.qualifier.billed': 'Billed',
  'common.state.qualifier.collected': 'Collected',
};

const loader: CatalogueLoader = (locale, prefix) => {
  const file = resolve(__dirname, '../../i18n/locales', locale, `${prefix}.json`);
  const messages = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Messages) : {};
  return Promise.resolve(prefix === 'common' ? { ...messages, ...qualifierWords } : messages);
};

export async function makeI18n(locale = 'en-IN') {
  const i18n = await createI18n({ locale, hindiEnabled: true, loader });
  await i18n.enterRoute(['common', 'shl', 'cmd', 'cat', 'wsp']);
  return i18n;
}

export async function renderWithCopy(ui: ReactElement, options: { locale?: string; orgTimeZone?: string } = {}) {
  const i18n = await makeI18n(options.locale);
  const wrap = (element: ReactElement) => (
    <CopyProvider i18n={i18n} orgTimeZone={options.orgTimeZone ?? 'Asia/Kolkata'}>
      {element}
    </CopyProvider>
  );
  const result = await render(wrap(ui));
  return {
    ...result,
    i18n,
    rerenderWithCopy: (next: ReactElement) => result.rerender(wrap(next)),
  };
}
