import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type IntlRecord = Record<string, unknown>;
const intl = Intl as unknown as IntlRecord;
const originalPlural = intl['PluralRules'];
const originalRelative = intl['RelativeTimeFormat'];

describe('Hermes polyfills', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    intl['PluralRules'] = originalPlural;
    intl['RelativeTimeFormat'] = originalRelative;
  });

  it('SHL-042: when Intl.PluralRules and RelativeTimeFormat are missing the entry installs them with en and hi data', async () => {
    delete intl['PluralRules'];
    delete intl['RelativeTimeFormat'];
    await import('../polyfills/hermes.ts');

    const plural = new Intl.PluralRules('hi');
    expect(plural.select(0)).toBe('one');
    expect(plural.select(2)).toBe('other');
    expect(new Intl.PluralRules('en').select(1)).toBe('one');
    expect(new Intl.RelativeTimeFormat('en').format(-1, 'day')).toBe('1 day ago');
    expect(new Intl.RelativeTimeFormat('hi').format(2, 'day')).toContain('2');
  });

  it('SHL-042: when the engine already has them the entry leaves them alone', async () => {
    await import('../polyfills/hermes.ts');
    expect(intl['PluralRules']).toBe(originalPlural);
    expect(intl['RelativeTimeFormat']).toBe(originalRelative);
  });
});
