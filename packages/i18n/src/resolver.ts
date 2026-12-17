import { LOCALE_LABELS, isShippedLocale } from './locales.ts';
import type { ShippedLocale } from './locales.ts';

export type Surface = 'field' | 'office' | 'link';

export interface LocaleOffer {
  locale: ShippedLocale;
  label: string;
}

// SHL-059: the field app and link pages launch with en-IN and hi-IN; office web with en-IN only.
export function enabledFor(surface: Surface, options: { hindiEnabled: boolean }): readonly ShippedLocale[] {
  return surface !== 'office' && options.hindiEnabled ? ['en-IN', 'hi-IN'] : ['en-IN'];
}

export function offeredLocales(options: { surface: Surface; hindiEnabled: boolean }): LocaleOffer[] {
  return enabledFor(options.surface, options).map((locale) => ({ locale, label: LOCALE_LABELS[locale] }));
}

function matchEnabled(tag: string | undefined, enabled: readonly ShippedLocale[]): ShippedLocale | undefined {
  if (tag === undefined || tag === '') return undefined;
  const normal = tag.replace('_', '-').toLowerCase();
  const exact = enabled.find((locale) => locale.toLowerCase() === normal);
  if (exact !== undefined) return exact;
  const language = normal.split('-')[0];
  return enabled.find((locale) => locale.toLowerCase().split('-')[0] === language);
}

export interface ResolveInput {
  user?: string | undefined;
  org?: string | undefined;
  device?: string | readonly string[] | undefined;
  surface: Surface;
  hindiEnabled: boolean;
}

// SHL-041, SHL-059: user preference, then org default, then device language, then en-IN.
export function resolveLocale(input: ResolveInput): ShippedLocale {
  const device = input.device === undefined ? [] : typeof input.device === 'string' ? [input.device] : input.device;
  const enabled = enabledFor(input.surface, input);
  for (const candidate of [input.user, input.org, ...device]) {
    const match = matchEnabled(candidate, enabled);
    if (match !== undefined) return match;
  }
  return 'en-IN';
}

// SHT-045: lookup order for messages. A locale we do not know ends in plain `en`.
export function localeFallbackChain(locale: string): string[] {
  if (!isShippedLocale(locale)) return ['en'];
  return locale === 'en-IN' ? ['en-IN', 'en'] : [locale, 'en-IN', 'en'];
}
