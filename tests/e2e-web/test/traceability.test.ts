import { describe, expect, it } from 'vitest';
import { buildTable, extractIds, problems, summarize } from '../traceability/traceability.ts';

describe('traceability of the slice-1 and slice-2 web requirement IDs', () => {
  it('the check reads IDs written as lists and ranges in test titles', () => {
    expect(extractIds('CTT-046/047: add model')).toEqual(['CTT-046', 'CTT-047']);
    expect(extractIds('WST-039, 067 a11y')).toEqual(['WST-039', 'WST-067']);
    expect(extractIds('CAT-003 / CAT-004: ranges')).toEqual(['CAT-003', 'CAT-004']);
    expect(extractIds('CMD-010..012 idempotency')).toEqual(['CMD-010', 'CMD-011', 'CMD-012']);
    expect(extractIds('CAT-037 and CTT-038: cost')).toEqual(['CAT-037', 'CTT-038']);
  });

  it('every In ID of the plan has a test, a design-review row or a reasoned deferral', () => {
    const table = buildTable();
    process.stdout.write(`traceability: ${JSON.stringify(summarize(table))}\n`);
    expect(problems(table)).toEqual([]);
  });
});
