import { describe, expect, it } from 'vitest';
import { ASSET_STATES, foundTarget, transitionAsset } from '../src/index.ts';

const VALID_PAIRS = new Set([
  'available>out',
  'available>inspection',
  'available>repair',
  'available>retired',
  'available>lost',
  'out>inspection',
  'out>lost',
  'inspection>available',
  'inspection>repair',
  'inspection>retired',
  'inspection>lost',
  'repair>repair',
  'repair>inspection',
  'repair>retired',
  'repair>lost',
  'lost>out',
  'lost>inspection',
  'lost>retired',
]);

describe('asset state transitions', () => {
  it('CTT-019: exactly the 18 pairs of the section 4.3 table pass; the other 18 of 36 are INVALID_TRANSITION', () => {
    expect(ASSET_STATES).toEqual(['available', 'out', 'inspection', 'repair', 'retired', 'lost']);
    let passed = 0;
    let pairs = 0;
    for (const from of ASSET_STATES) {
      for (const to of ASSET_STATES) {
        pairs += 1;
        const result = transitionAsset(from, to);
        if (VALID_PAIRS.has(`${from}>${to}`)) {
          passed += 1;
          expect(result, `${from} to ${to}`).toEqual({ ok: true, value: to });
        } else {
          expect(result, `${from} to ${to}`).toEqual({ ok: false, error: { code: 'INVALID_TRANSITION', from, to } });
        }
      }
    }
    expect(pairs).toBe(36);
    expect(passed).toBe(VALID_PAIRS.size);
  });

  it('CTT-019: retired is terminal', () => {
    for (const to of ASSET_STATES) {
      expect(transitionAsset('retired', to).ok).toBe(false);
    }
  });

  it('CAT-024: a found unit returns to out if it was out before it was lost, else to inspection', () => {
    expect(foundTarget('out')).toBe('out');
    expect(foundTarget('available')).toBe('inspection');
    expect(foundTarget('repair')).toBe('inspection');
    expect(foundTarget('inspection')).toBe('inspection');
  });
});
