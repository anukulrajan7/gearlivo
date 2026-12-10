import { describe, expect, it } from 'vitest';
import { modelNameKey, normalizeAssetTag } from '../src/index.ts';

describe('CAT-002 model name key', () => {
  it('CTT-002: trim, case-fold and space collapse make the same key', () => {
    expect(modelNameKey('Dell', 'Latitude 5440')).toBe(modelNameKey(' dell ', '  latitude   5440 '));
    expect(modelNameKey('Dell', 'Latitude  5440 ')).toBe(modelNameKey('DELL', 'latitude 5440'));
    expect(modelNameKey('Dell', 'Latitude 5440')).not.toBe(modelNameKey('Dell', 'Latitude 5441'));
  });
});

describe('CAT-051 asset tag', () => {
  it('CTT-056: a tag is trimmed and keyed in uppercase', () => {
    const result = normalizeAssetTag(' ac-0007 ');
    expect(result.ok && result.value).toEqual({ entered: 'ac-0007', key: 'AC-0007' });
  });

  it('CTT-056: 21 characters, an inner space or an empty tag is rejected', () => {
    expect(normalizeAssetTag('A'.repeat(21)).ok).toBe(false);
    expect(normalizeAssetTag('AC 0007').ok).toBe(false);
    expect(normalizeAssetTag('   ').ok).toBe(false);
    expect(normalizeAssetTag('A'.repeat(20)).ok).toBe(true);
  });
});
