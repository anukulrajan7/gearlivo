import { describe, expect, it } from 'vitest';
import { validateAssetFinancials } from '../src/index.ts';

const TODAY = '2026-12-10';

function failedFields(result: ReturnType<typeof validateAssetFinancials>): string[] {
  return result.ok ? [] : result.error.map((fieldError) => fieldError.field);
}

describe('asset financial fields', () => {
  it('CTT-016: a purchase date tomorrow, an early warranty, a long warranty and a negative cost each fail per field', () => {
    expect(failedFields(validateAssetFinancials({ purchaseDate: '2026-12-11' }, TODAY))).toEqual(['purchaseDate']);
    expect(
      failedFields(validateAssetFinancials({ purchaseDate: '2025-01-10', warrantyEnd: '2025-01-09' }, TODAY)),
    ).toEqual(['warrantyEnd']);
    expect(
      failedFields(validateAssetFinancials({ purchaseDate: '2015-01-10', warrantyEnd: '2026-01-10' }, TODAY)),
    ).toEqual(['warrantyEnd']);
    expect(failedFields(validateAssetFinancials({ purchaseCostPaise: -1 }, TODAY))).toEqual(['purchaseCostPaise']);
  });

  it('CTT-016: valid values pass; cost is integer paise within 0 to 100,00,00,000', () => {
    const valid = { purchaseDate: '2025-01-10', warrantyEnd: '2028-01-10', purchaseCostPaise: 4_500_000 };
    expect(validateAssetFinancials(valid, TODAY)).toEqual({ ok: true, value: valid });
    expect(validateAssetFinancials({ purchaseCostPaise: 0 }, TODAY).ok).toBe(true);
    expect(validateAssetFinancials({ purchaseCostPaise: 10_000_000_000 }, TODAY).ok).toBe(true);
    expect(failedFields(validateAssetFinancials({ purchaseCostPaise: 10_000_000_001 }, TODAY))).toEqual(['purchaseCostPaise']);
    expect(failedFields(validateAssetFinancials({ purchaseCostPaise: 12.5 }, TODAY))).toEqual(['purchaseCostPaise']);
  });

  it('CAT-015: today is allowed; exactly 10 years after purchase is allowed; one day more is not', () => {
    expect(validateAssetFinancials({ purchaseDate: TODAY }, TODAY).ok).toBe(true);
    expect(validateAssetFinancials({ purchaseDate: '2016-03-05', warrantyEnd: '2026-03-05' }, TODAY).ok).toBe(true);
    expect(validateAssetFinancials({ purchaseDate: '2016-03-05', warrantyEnd: '2026-03-06' }, TODAY).ok).toBe(false);
    expect(validateAssetFinancials({ purchaseDate: '2016-03-05', warrantyEnd: '2016-03-05' }, TODAY).ok).toBe(true);
  });

  it('CAT-015: a malformed or impossible date fails', () => {
    expect(failedFields(validateAssetFinancials({ purchaseDate: '2025-02-30' }, TODAY))).toEqual(['purchaseDate']);
    expect(failedFields(validateAssetFinancials({ purchaseDate: '10/01/2025' }, TODAY))).toEqual(['purchaseDate']);
  });
});
