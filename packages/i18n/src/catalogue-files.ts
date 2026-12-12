import { existsSync, readFileSync } from 'node:fs';
import { PREFIXES } from './locales.ts';
import type { Prefix } from './locales.ts';

export type Catalogue = Record<string, string>;
export type Catalogues = Record<string, Catalogue>;

const LOCALES_DIR = new URL('../locales/', import.meta.url);

export const CATALOGUE_LOCALES = ['en-IN', 'hi-IN'] as const;

function readJson(path: URL): unknown {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function isCatalogue(value: unknown): value is Catalogue {
  return typeof value === 'object' && value !== null && Object.values(value).every((entry) => typeof entry === 'string');
}

// Node only: used by tests and the catalogue check, never by an app bundle.
export function readCatalogue(locale: string, prefix: Prefix): Catalogue {
  const path = new URL(`${locale}/${prefix}.json`, LOCALES_DIR);
  if (!existsSync(path)) return {};
  const data = readJson(path);
  if (!isCatalogue(data)) throw new TypeError(`${locale}/${prefix}.json must map keys to strings`);
  const stray = Object.keys(data).filter((key) => !key.startsWith(`${prefix}.`));
  if (stray.length > 0) throw new TypeError(`${locale}/${prefix}.json holds keys of another prefix: ${stray.join(', ')}`);
  return data;
}

export function readAllCatalogues(): Catalogues {
  const result: Catalogues = {};
  for (const locale of CATALOGUE_LOCALES) {
    result[locale] = Object.assign({}, ...PREFIXES.map((prefix) => readCatalogue(locale, prefix))) as Catalogue;
  }
  return result;
}

export interface LocaleMeta {
  status: string;
}

export function readLocaleMeta(locale: string): LocaleMeta | undefined {
  const path = new URL(`${locale}/_meta.json`, LOCALES_DIR);
  if (!existsSync(path)) return undefined;
  const data = readJson(path);
  if (typeof data === 'object' && data !== null && 'status' in data && typeof data.status === 'string') {
    return { status: data.status };
  }
  return undefined;
}
