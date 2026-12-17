import { describe, expect, it } from 'vitest';
import { createI18n } from '../src/create-i18n.ts';
import { bundledLoader } from '../src/catalogue-loader.ts';
import type { MissingKeyReport } from '../src/create-i18n.ts';

describe('createI18n', () => {
  it('SHT-047: shl and common are loaded when the instance is ready, a feature prefix loads on route entry', async () => {
    const i18n = await createI18n({ locale: 'en-IN', hindiEnabled: false });
    expect(i18n.loadedPrefixes('en-IN')).toEqual(['common', 'shl']);
    expect(i18n.t('shl.tab.today')).toBe('Today');
    expect(i18n.t('wsp.team.title')).toBe('wsp.team.title');

    await i18n.enterRoute(['wsp']);
    expect(i18n.loadedPrefixes('en-IN')).toEqual(['common', 'shl', 'wsp']);
    expect(i18n.t('wsp.team.title')).toBe('Team');
  });

  it('SHT-047: entering a route twice loads its prefix once', async () => {
    const i18n = await createI18n({ locale: 'en-IN', hindiEnabled: false });
    await i18n.enterRoute(['cat']);
    await i18n.enterRoute(['cat']);
    expect(i18n.loadedPrefixes('en-IN').filter((prefix) => prefix === 'cat')).toHaveLength(1);
  });

  it('SHT-047: concurrent enterRoute calls for one prefix share one load and report no false missing key', async () => {
    const reports: MissingKeyReport[] = [];
    const calls: string[] = [];
    const i18n = await createI18n({
      locale: 'en-IN',
      hindiEnabled: false,
      onMissingKey: (report) => reports.push(report),
      loader: async (locale, prefix) => {
        calls.push(`${locale}/${prefix}`);
        await new Promise((resolve) => setTimeout(resolve, 10));
        return bundledLoader(locale, prefix);
      },
    });
    calls.length = 0;
    await Promise.all([i18n.enterRoute(['wsp']), i18n.enterRoute(['wsp'])]);
    expect(calls).toEqual(['en-IN/wsp']);
    expect(i18n.t('wsp.team.title')).toBe('Team');
    expect(reports).toEqual([]);
  });

  it('SHT-047: a second enterRoute while the first is still loading waits for the same load', async () => {
    const i18n = await createI18n({
      locale: 'en-IN',
      hindiEnabled: false,
      loader: async (locale, prefix) => {
        await new Promise((resolve) => setTimeout(resolve, 10));
        return bundledLoader(locale, prefix);
      },
    });
    const first = i18n.enterRoute(['cat']);
    await i18n.enterRoute(['cat']);
    expect(i18n.t('cat.list.count', { count: 2 })).toBe('2 assets');
    await first;
  });

  it('SHT-047: a loader that rejects once can be retried', async () => {
    let fail = true;
    const i18n = await createI18n({
      locale: 'en-IN',
      hindiEnabled: false,
      loader: async (locale, prefix) => {
        if (prefix === 'wsp' && fail) {
          fail = false;
          throw new Error('network');
        }
        return bundledLoader(locale, prefix);
      },
    });
    await expect(i18n.enterRoute(['wsp'])).rejects.toThrow('network');
    expect(i18n.loadedPrefixes('en-IN')).not.toContain('wsp');
    await i18n.enterRoute(['wsp']);
    expect(i18n.t('wsp.team.title')).toBe('Team');
  });

  it('SHT-047: a key missing in hi-IN falls back to English and is reported once', async () => {
    const reports: MissingKeyReport[] = [];
    const i18n = await createI18n({ locale: 'hi-IN', hindiEnabled: true, onMissingKey: (report) => reports.push(report) });
    await i18n.enterRoute(['wsp']);
    expect(i18n.t('wsp.team.title')).toBe('Team');
    expect(i18n.t('wsp.team.title')).toBe('Team');
    expect(reports).toEqual([{ key: 'wsp.team.title', locale: 'hi-IN', fellBackTo: 'en-IN' }]);
  });

  it('SHT-047: a key that exists nowhere returns the key and is reported once', async () => {
    const reports: MissingKeyReport[] = [];
    const i18n = await createI18n({ locale: 'en-IN', hindiEnabled: false, onMissingKey: (report) => reports.push(report) });
    expect(i18n.t('shl.nope.never')).toBe('shl.nope.never');
    expect(i18n.t('shl.nope.never')).toBe('shl.nope.never');
    expect(reports).toEqual([{ key: 'shl.nope.never', locale: 'en-IN', fellBackTo: undefined }]);
  });

  it('SHL-042: ICU plurals and placeholders format', async () => {
    const i18n = await createI18n({ locale: 'en-IN', hindiEnabled: false });
    await i18n.enterRoute(['cat']);
    expect(i18n.t('shl.pill.waiting', { count: 1 })).toBe('1 waiting');
    expect(i18n.t('shl.pill.waiting', { count: 4 })).toBe('4 waiting');
    expect(i18n.t('cat.list.count', { count: 1 })).toBe('1 asset');
    expect(i18n.t('cat.list.count', { count: 12 })).toBe('12 assets');
    expect(i18n.t('shl.update.body', { current: '1.0.0', required: '1.2.0' })).toBe(
      'This version is no longer supported. Installed: 1.0.0. Required: 1.2.0.',
    );
  });

  it('SHL-059: Hindi loads only when the flag is on, otherwise the instance uses en-IN', async () => {
    const off = await createI18n({ locale: 'hi-IN', hindiEnabled: false });
    expect(off.locale).toBe('en-IN');
    expect(off.t('shl.tab.today')).toBe('Today');

    const on = await createI18n({ locale: 'hi-IN', hindiEnabled: true });
    expect(on.locale).toBe('hi-IN');
    expect(on.t('shl.tab.today')).toBe('आज');
    expect(on.t('shl.pill.waiting', { count: 3 })).toBe('3 रुके हैं');
  });

  it('SHL-059: setLocale switches language and loads the prefixes already in use', async () => {
    const i18n = await createI18n({ locale: 'en-IN', hindiEnabled: true });
    await i18n.setLocale('hi-IN');
    expect(i18n.locale).toBe('hi-IN');
    expect(i18n.t('shl.more.signOut')).toBe('साइन आउट');
  });

  it('SHL-059: setLocale with an unknown locale or hi-IN with the flag off keeps en-IN', async () => {
    const i18n = await createI18n({ locale: 'en-IN', hindiEnabled: false });
    await i18n.setLocale('xx');
    expect(i18n.locale).toBe('en-IN');
    await i18n.setLocale('hi-IN');
    expect(i18n.locale).toBe('en-IN');
    expect(i18n.t('shl.tab.today')).toBe('Today');
  });

  it('DS-039: the en-XA pseudo-locale can be selected and wraps text in brackets', async () => {
    const i18n = await createI18n({ locale: 'en-XA', hindiEnabled: false });
    expect(i18n.t('shl.tab.today').startsWith('[')).toBe(true);
    expect(i18n.t('shl.pill.waiting', { count: 2 })).toContain('2');
  });
});
