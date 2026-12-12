import { TYPE, parse } from '@formatjs/icu-messageformat-parser';
import type { MessageFormatElement } from '@formatjs/icu-messageformat-parser';
import { SOURCE_LOCALE, isPrefix } from './locales.ts';

export type ProblemKind =
  | 'bad-key'
  | 'icu-parse'
  | 'missing-key'
  | 'unused-key'
  | 'extra-key'
  | 'placeholder-mismatch';

export interface CatalogueProblem {
  kind: ProblemKind;
  key: string;
  locale: string;
  detail?: string;
}

export interface CheckResult {
  ok: boolean;
  problems: CatalogueProblem[];
}

export interface CheckInput {
  catalogues: Record<string, Record<string, string>>;
  usedKeys?: readonly string[];
}

const KEY_SHAPE = /^[a-z]+(\.[A-Za-z0-9_]+)+$/;

function collectArguments(elements: readonly MessageFormatElement[], into: Set<string>): void {
  for (const element of elements) {
    switch (element.type) {
      case TYPE.literal:
      case TYPE.pound:
        break;
      case TYPE.tag:
        collectArguments(element.children, into);
        break;
      case TYPE.plural:
      case TYPE.select:
        into.add(element.value);
        for (const option of Object.values(element.options)) collectArguments(option.value, into);
        break;
      case TYPE.argument:
      case TYPE.number:
      case TYPE.date:
      case TYPE.time:
        into.add(element.value);
        break;
    }
  }
}

export function placeholdersOf(message: string): string[] {
  const names = new Set<string>();
  collectArguments(parse(message), names);
  return [...names].sort();
}

// ADR-0016 "Extraction and lint": fails on a used key missing from en-IN, an en-IN key nothing uses,
// an ICU message that does not parse, and a translation that drifts from the English placeholders.
export function checkCatalogues(input: CheckInput): CheckResult {
  const problems: CatalogueProblem[] = [];
  const source = input.catalogues[SOURCE_LOCALE] ?? {};

  for (const [locale, catalogue] of Object.entries(input.catalogues)) {
    for (const [key, message] of Object.entries(catalogue)) {
      const prefix = key.split('.')[0] ?? '';
      if (!KEY_SHAPE.test(key) || !isPrefix(prefix)) {
        problems.push({ kind: 'bad-key', key, locale });
        continue;
      }
      let names: string[];
      try {
        names = placeholdersOf(message);
      } catch (error) {
        problems.push({ kind: 'icu-parse', key, locale, detail: error instanceof Error ? error.message : String(error) });
        continue;
      }
      if (locale === SOURCE_LOCALE) continue;
      const expected = safePlaceholders(source[key]);
      if (expected === undefined) {
        problems.push({ kind: 'extra-key', key, locale });
      } else if (expected.join('|') !== names.join('|')) {
        problems.push({ kind: 'placeholder-mismatch', key, locale });
      }
    }
  }

  if (input.usedKeys !== undefined) {
    const used = new Set(input.usedKeys);
    for (const key of used) {
      if (!(key in source)) problems.push({ kind: 'missing-key', key, locale: SOURCE_LOCALE });
    }
    for (const key of Object.keys(source)) {
      if (!used.has(key)) problems.push({ kind: 'unused-key', key, locale: SOURCE_LOCALE });
    }
  }

  return { ok: problems.length === 0, problems };
}

function safePlaceholders(message: string | undefined): string[] | undefined {
  if (message === undefined) return undefined;
  try {
    return placeholdersOf(message);
  } catch {
    return undefined;
  }
}
