import { describe, expect, it } from 'vitest';
import { enabledFor, localeFallbackChain, offeredLocales, resolveLocale } from '../src/resolver.ts';


describe('resolveLocale', () => {
  it('SHT-045: user locale hi-IN gives hi-IN; none plus org default en-IN gives en-IN; an unknown locale falls back to en', () => {
    expect(resolveLocale({ user: 'hi-IN', surface: 'field', hindiEnabled: true })).toBe('hi-IN');
    expect(resolveLocale({ org: 'en-IN', surface: 'field', hindiEnabled: true })).toBe('en-IN');
    expect(localeFallbackChain('xx-ZZ')).toEqual(['en']);
    expect(localeFallbackChain('hi-IN')).toEqual(['hi-IN', 'en-IN', 'en']);
    expect(localeFallbackChain('en-IN')).toEqual(['en-IN', 'en']);
  });

  it('SHT-045: the order is user preference, org default, device, then en-IN', () => {
    expect(resolveLocale({ user: 'en-IN', org: 'hi-IN', device: 'hi-IN', surface: 'field', hindiEnabled: true })).toBe('en-IN');
    expect(resolveLocale({ org: 'hi-IN', device: 'en-US', surface: 'field', hindiEnabled: true })).toBe('hi-IN');
    expect(resolveLocale({ device: 'hi-IN', surface: 'field', hindiEnabled: true })).toBe('hi-IN');
    expect(resolveLocale({ surface: 'field', hindiEnabled: true })).toBe('en-IN');
  });

  it('SHT-045: an unknown or disabled user locale is skipped, not returned', () => {
    expect(resolveLocale({ user: 'xx-ZZ', org: 'en-IN', surface: 'field', hindiEnabled: true })).toBe('en-IN');
    expect(resolveLocale({ user: 'ta-IN', device: 'hi-IN', surface: 'field', hindiEnabled: true })).toBe('hi-IN');
    expect(resolveLocale({ user: 'hi-IN', surface: 'field', hindiEnabled: false })).toBe('en-IN');
  });

  it('SHT-070: a field build opens in hi-IN, en-IN and en-IN for device language Hindi, English and French', () => {
    expect(resolveLocale({ device: 'hi', surface: 'field', hindiEnabled: true })).toBe('hi-IN');
    expect(resolveLocale({ device: 'hi-IN', surface: 'field', hindiEnabled: true })).toBe('hi-IN');
    expect(resolveLocale({ device: 'hi_IN', surface: 'field', hindiEnabled: true })).toBe('hi-IN');
    expect(resolveLocale({ device: 'en-US', surface: 'field', hindiEnabled: true })).toBe('en-IN');
    expect(resolveLocale({ device: 'fr-FR', surface: 'field', hindiEnabled: true })).toBe('en-IN');
  });

  it('SHT-070: the first device language that is enabled wins', () => {
    expect(resolveLocale({ device: ['fr-FR', 'hi-IN', 'en-US'], surface: 'field', hindiEnabled: true })).toBe('hi-IN');
    expect(resolveLocale({ device: ['fr-FR', 'de-DE'], surface: 'field', hindiEnabled: true })).toBe('en-IN');
  });

  it('SHL-059: with the Hindi flag off a Hindi device still opens in en-IN', () => {
    expect(resolveLocale({ device: 'hi-IN', surface: 'field', hindiEnabled: false })).toBe('en-IN');
  });
});

describe('surface-aware enablement', () => {
  it('SHT-070: office web is en-IN only even when the device is Hindi and the flag is on', () => {
    expect(resolveLocale({ surface: 'office', hindiEnabled: true, device: 'hi' })).toBe('en-IN');
    expect(resolveLocale({ surface: 'office', hindiEnabled: true, user: 'hi-IN' })).toBe('en-IN');
    expect(resolveLocale({ surface: 'field', hindiEnabled: true, device: 'hi' })).toBe('hi-IN');
  });

  it('SHL-059: enabledFor is the single source for both functions', () => {
    expect(enabledFor('office', { hindiEnabled: true })).toEqual(['en-IN']);
    expect(enabledFor('field', { hindiEnabled: true })).toEqual(['en-IN', 'hi-IN']);
    expect(enabledFor('field', { hindiEnabled: false })).toEqual(['en-IN']);
  });
});

describe('offeredLocales', () => {
  it('SHT-070: the field app and link pages offer English and हिन्दी, each in its own script', () => {
    expect(offeredLocales({ surface: 'field', hindiEnabled: true })).toEqual([
      { locale: 'en-IN', label: 'English' },
      { locale: 'hi-IN', label: 'हिन्दी' },
    ]);
    expect(offeredLocales({ surface: 'link', hindiEnabled: true }).map((offer) => offer.locale)).toEqual(['en-IN', 'hi-IN']);
  });

  it('SHT-070: office web offers only en-IN', () => {
    expect(offeredLocales({ surface: 'office', hindiEnabled: true }).map((offer) => offer.locale)).toEqual(['en-IN']);
  });

  it('SHL-059: the Hindi flag off removes हिन्दी everywhere', () => {
    expect(offeredLocales({ surface: 'field', hindiEnabled: false }).map((offer) => offer.locale)).toEqual(['en-IN']);
    expect(offeredLocales({ surface: 'link', hindiEnabled: false }).map((offer) => offer.locale)).toEqual(['en-IN']);
  });
});
