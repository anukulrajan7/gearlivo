import type { Decorator, Loader, Preview } from '@storybook/react-vite';
import { useEffect } from 'react';
import { UiProvider } from '@gearlivo/ui-web';
import { createI18n } from '@gearlivo/i18n';
import type { I18n } from '@gearlivo/i18n';
import './preview.css';

const ORG_TIME_ZONE = 'Asia/Kolkata';
const LOCALES = ['en-IN', 'en-XA'] as const;
const THEMES = ['light', 'dark'] as const;

type Theme = (typeof THEMES)[number];
type Locale = (typeof LOCALES)[number];

const catalogues = new Map<Locale, Promise<I18n>>();

function i18nFor(locale: Locale): Promise<I18n> {
  let cached = catalogues.get(locale);
  if (cached === undefined) {
    cached = createI18n({ locale, hindiEnabled: false }).then(async (i18n) => {
      await i18n.enterRoute(['common', 'shl', 'cmd', 'gp', 'sa', 'evd']);
      return i18n;
    });
    catalogues.set(locale, cached);
  }
  return cached;
}

function pick<T extends string>(allowed: readonly T[], value: unknown, fallback: T): T {
  return allowed.find((candidate) => candidate === value) ?? fallback;
}

const loadI18n: Loader = async ({ globals }) => ({ i18n: await i18nFor(pick(LOCALES, globals['locale'], 'en-IN')) });

function Page({ theme, locale, children }: { theme: Theme; locale: Locale; children: React.ReactNode }) {
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.lang = locale === 'en-XA' ? 'en' : locale;
    document.documentElement.dataset['locale'] = locale;
  }, [theme, locale]);
  return <>{children}</>;
}

const withWorkbench: Decorator = (Story, { globals, loaded }) => {
  const theme = pick(THEMES, globals['theme'], 'light');
  const locale = pick(LOCALES, globals['locale'], 'en-IN');
  document.documentElement.classList.toggle('dark', theme === 'dark');
  const i18n = loaded['i18n'] as I18n;
  return (
    <Page theme={theme} locale={locale}>
      <UiProvider i18n={i18n} orgTimeZone={ORG_TIME_ZONE}>
        <Story />
      </UiProvider>
    </Page>
  );
};

const preview: Preview = {
  loaders: [loadI18n],
  decorators: [withWorkbench],
  initialGlobals: { theme: 'light', locale: 'en-IN' },
  globalTypes: {
    theme: {
      description: 'Colour theme: toggles the dark class on the document (DS-OQ-02: the app itself follows the system).',
      toolbar: { title: 'Theme', icon: 'mirror', dynamicTitle: true, items: THEMES.map((value) => ({ value, title: value })) },
    },
    locale: {
      description: 'Locale: en-IN, or the en-XA pseudo-locale (DS-039).',
      toolbar: { title: 'Locale', icon: 'globe', dynamicTitle: true, items: LOCALES.map((value) => ({ value, title: value })) },
    },
  },
  parameters: { layout: 'padded', controls: { disable: true } },
};

export default preview;
