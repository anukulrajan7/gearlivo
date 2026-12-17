import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { findThirdPartyFontHosts } from '@gearlivo/config/lint-rules';
import { describe, expect, it } from 'vitest';

const indexHtml = readFileSync(join(import.meta.dirname, '..', 'index.html'), 'utf8');

describe('apps/web shell', () => {
  it('T0: index.html mounts the app on #root and shows no copy of its own', () => {
    expect(indexHtml).toContain('<div id="root"></div>');
    expect(indexHtml).toContain('<title>Gearlivo</title>');
  });

  it('DST-081: index.html requests no third-party font host', () => {
    expect(findThirdPartyFontHosts(indexHtml)).toEqual([]);
  });
});
