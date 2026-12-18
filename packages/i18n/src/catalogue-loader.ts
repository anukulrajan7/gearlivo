import type { Prefix, ShippedLocale } from './locales.ts';

export type Messages = Record<string, string>;
export type CatalogueLoader = (locale: ShippedLocale, prefix: Prefix) => Promise<Messages>;

type Importer = () => Promise<{ default: Messages }>;

// One literal import per file so Vite and Metro can split each prefix into its own chunk (SHL-043).
// hi-IN has no `cat` file: the field app does not show the catalogue screens in Hindi yet.
const IMPORTERS: Record<ShippedLocale, Partial<Record<Prefix, Importer>>> = {
  'en-IN': {
    common: () => import('../locales/en-IN/common.json'),
    shl: () => import('../locales/en-IN/shl.json'),
    wsp: () => import('../locales/en-IN/wsp.json'),
    cat: () => import('../locales/en-IN/cat.json'),
    cmd: () => import('../locales/en-IN/cmd.json'),
    sa: () => import('../locales/en-IN/sa.json'),
    rf: () => import('../locales/en-IN/rf.json'),
    cur: () => import('../locales/en-IN/cur.json'),
    gp: () => import('../locales/en-IN/gp.json'),
    lnk: () => import('../locales/en-IN/lnk.json'),
  },
  'hi-IN': {
    common: () => import('../locales/hi-IN/common.json'),
    shl: () => import('../locales/hi-IN/shl.json'),
    wsp: () => import('../locales/hi-IN/wsp.json'),
    cmd: () => import('../locales/hi-IN/cmd.json'),
    gp: () => import('../locales/hi-IN/gp.json'),
    lnk: () => import('../locales/hi-IN/lnk.json'),
  },
};

export const bundledLoader: CatalogueLoader = async (locale, prefix) => {
  const importer = IMPORTERS[locale][prefix];
  if (importer === undefined) return {};
  return (await importer()).default;
};
