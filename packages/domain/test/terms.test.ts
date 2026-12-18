import { describe, expect, it } from 'vitest';
import { TERMS_PLACEHOLDERS, TERMS_V1, fillTerms, termsTemplateFor } from '../src/index.ts';

const values = { org_name: 'Acme Rentals', customer_name: 'Beta Co', start_on: '1 Jan 2029', end_on: '5 Jan 2029', deposit: '₹ 50,000.00', line_count: '3' };

describe('terms template', () => {
  it('GP-036: the version is pinned by name and found again', () => {
    expect(TERMS_V1.version).toBe('terms-2026-12');
    expect(termsTemplateFor('terms-2026-12')).toBe(TERMS_V1);
    expect(termsTemplateFor('terms-2099-01')).toBeUndefined();
  });

  it('GP-035: every placeholder in the template is known and fills completely', () => {
    const text = TERMS_V1.clauses.map((clause) => clause.body).join('\n');
    const used = new Set([...text.matchAll(/\{\{([a-z_]+)\}\}/g)].map((match) => match[1]));
    for (const key of used) expect(TERMS_PLACEHOLDERS as readonly (string | undefined)[]).toContain(key);
    expect(fillTerms(text, values)).not.toMatch(/\{\{/);
    expect(fillTerms(text, values)).toContain('Acme Rentals');
  });

  it('GP-035: an unknown placeholder is left as written, and a value is not re-expanded', () => {
    expect(fillTerms('{{nope}} {{org_name}}', { ...values, org_name: '{{deposit}}' })).toBe('{{nope}} {{deposit}}');
  });
});
