<<<<<<< HEAD
export const PREFIXES = ['common', 'shl', 'wsp', 'cat', 'cmd', 'sa'] as const;
||||||| parent of 3040fe7 (feat(contracts,i18n): price policy commands, preview read, finance errors and rf copy)
export const PREFIXES = ['common', 'shl', 'wsp', 'cat', 'cmd'] as const;
=======
export const PREFIXES = ['common', 'shl', 'wsp', 'cat', 'cmd', 'rf'] as const;
>>>>>>> 3040fe7 (feat(contracts,i18n): price policy commands, preview read, finance errors and rf copy)
export type Prefix = (typeof PREFIXES)[number];

export const BASE_PREFIXES: readonly Prefix[] = ['common', 'shl'];

export const SOURCE_LOCALE = 'en-IN';
export const PSEUDO_LOCALE = 'en-XA';

export type ShippedLocale = 'en-IN' | 'hi-IN';
export type AppLocale = ShippedLocale | typeof PSEUDO_LOCALE;

export const LOCALE_LABELS: Record<ShippedLocale, string> = {
  'en-IN': 'English',
  'hi-IN': 'हिन्दी',
};

export function isShippedLocale(value: string): value is ShippedLocale {
  return value === 'en-IN' || value === 'hi-IN';
}

export function isPrefix(value: string): value is Prefix {
  return (PREFIXES as readonly string[]).includes(value);
}
