import { createInstance } from 'i18next';
import ICU from 'i18next-icu';
import { bundledLoader } from './catalogue-loader.ts';
import type { CatalogueLoader } from './catalogue-loader.ts';
import { BASE_PREFIXES, PREFIXES, PSEUDO_LOCALE, SOURCE_LOCALE, isShippedLocale } from './locales.ts';
import type { AppLocale, Prefix } from './locales.ts';
import { pseudoCatalogue } from './pseudo.ts';

export interface MissingKeyReport {
  key: string;
  locale: AppLocale;
  fellBackTo: 'en-IN' | undefined;
}

export interface CreateI18nOptions {
  locale: string;
  hindiEnabled: boolean;
  onMissingKey?: (report: MissingKeyReport) => void;
  loader?: CatalogueLoader;
}

export type TranslationValues = Record<string, string | number>;

export interface I18n {
  readonly locale: AppLocale;
  t: (key: string, values?: TranslationValues) => string;
  enterRoute: (prefixes: readonly Prefix[]) => Promise<void>;
  setLocale: (locale: string) => Promise<void>;
  loadedPrefixes: (locale: AppLocale) => Prefix[];
}

// SHL-059: hi-IN is a draft behind a flag. Without the flag, or for a locale we do not know, we use en-IN.
function gate(locale: string, hindiEnabled: boolean): AppLocale {
  if (locale === PSEUDO_LOCALE) return PSEUDO_LOCALE;
  if (locale === 'hi-IN' && hindiEnabled) return 'hi-IN';
  return SOURCE_LOCALE;
}

// ADR-0016: one i18next instance, ICU messages, flat dotted keys (a key such as `shl.firstSync` has
// children, which nested JSON cannot express), no namespaces at call sites.
export async function createI18n(options: CreateI18nOptions): Promise<I18n> {
  const loader = options.loader ?? bundledLoader;
  const instance = createInstance();
  const loaded = new Map<AppLocale, Set<Prefix>>();
  const inFlight = new Map<string, Promise<void>>();
  const reported = new Set<string>();
  let current = gate(options.locale, options.hindiEnabled);

  await instance.use(new ICU()).init({
    lng: current,
    fallbackLng: SOURCE_LOCALE,
    load: 'currentOnly',
    keySeparator: false,
    nsSeparator: false,
    defaultNS: 'translation',
    ns: ['translation'],
    resources: {},
    interpolation: { escapeValue: false },
    returnNull: false,
  });

  async function fetchPrefix(locale: AppLocale, prefix: Prefix): Promise<void> {
    const messages =
      locale === PSEUDO_LOCALE
        ? pseudoCatalogue(await loader(SOURCE_LOCALE, prefix))
        : await loader(isShippedLocale(locale) ? locale : SOURCE_LOCALE, prefix);
    instance.addResourceBundle(locale, 'translation', messages, true, true);
    const have = loaded.get(locale) ?? new Set<Prefix>();
    have.add(prefix);
    loaded.set(locale, have);
  }

  // SHT-047: callers that ask for a prefix already loading wait for the same load; a failed load can be retried.
  function loadPrefix(locale: AppLocale, prefix: Prefix): Promise<void> {
    if (loaded.get(locale)?.has(prefix) === true) return Promise.resolve();
    const id = `${locale}|${prefix}`;
    const pending = inFlight.get(id);
    if (pending !== undefined) return pending;
    const started = fetchPrefix(locale, prefix).finally(() => inFlight.delete(id));
    inFlight.set(id, started);
    return started;
  }

  async function loadPrefixes(locale: AppLocale, prefixes: readonly Prefix[]): Promise<void> {
    for (const prefix of prefixes) {
      await loadPrefix(locale, prefix);
      if (locale !== SOURCE_LOCALE) await loadPrefix(SOURCE_LOCALE, prefix);
    }
  }

  function inUse(): Prefix[] {
    const all = new Set<Prefix>();
    for (const set of loaded.values()) for (const prefix of set) all.add(prefix);
    return PREFIXES.filter((prefix) => all.has(prefix));
  }

  function report(key: string, fellBackTo: MissingKeyReport['fellBackTo']): void {
    const id = `${current}|${key}`;
    if (reported.has(id)) return;
    reported.add(id);
    options.onMissingKey?.({ key, locale: current, fellBackTo });
  }

  await loadPrefixes(current, BASE_PREFIXES);

  return {
    get locale() {
      return current;
    },
    t(key, values) {
      if (instance.exists(key, { lng: current, fallbackLng: false })) {
        return instance.t(key, { ...values, lng: current });
      }
      const english = current !== SOURCE_LOCALE && instance.exists(key, { lng: SOURCE_LOCALE, fallbackLng: false });
      report(key, english ? SOURCE_LOCALE : undefined);
      return english ? instance.t(key, { ...values, lng: SOURCE_LOCALE }) : key;
    },
    enterRoute(prefixes) {
      return loadPrefixes(current, prefixes);
    },
    async setLocale(locale) {
      const next = gate(locale, options.hindiEnabled);
      await loadPrefixes(next, [...BASE_PREFIXES, ...inUse()]);
      await instance.changeLanguage(next);
      current = next;
    },
    loadedPrefixes(locale) {
      const have = loaded.get(locale) ?? new Set<Prefix>();
      return PREFIXES.filter((prefix) => have.has(prefix));
    },
  };
}
