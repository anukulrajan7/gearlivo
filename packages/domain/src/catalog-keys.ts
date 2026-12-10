import { err, ok } from './result.ts';
import type { Err, Ok } from './result.ts';

export interface AssetTagInvalid {
  readonly code: 'VALIDATION_FAILED';
  readonly field: 'asset_tag';
}

export interface NormalizedAssetTag {
  readonly entered: string;
  readonly key: string;
}

const ASSET_TAG_PATTERN = /^[A-Za-z0-9/-]{1,20}$/;

function foldText(value: string): string {
  return value.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
}

// CAT-002: make and model name compared after trim, case-fold and space collapse, within one category.
export function modelNameKey(make: string, name: string): string {
  return `${foldText(make)}|${foldText(name)}`;
}

// CAT-051: trimmed, 1 to 20 characters of letters, digits, dash and slash; the key is the uppercase form.
export function normalizeAssetTag(input: string): Ok<NormalizedAssetTag> | Err<AssetTagInvalid> {
  const entered = input.trim();
  if (!ASSET_TAG_PATTERN.test(entered)) return err({ code: 'VALIDATION_FAILED', field: 'asset_tag' });
  return ok({ entered, key: entered.toUpperCase() });
}
