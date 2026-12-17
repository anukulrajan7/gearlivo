import { describe, expect, it } from 'vitest';
import { assetListQuery } from '../../src/core/queries/assets.sql.ts';

describe('asset list search', () => {
  it('CAT-033: business ID and serial match by prefix, serial by suffix (3+ characters), make and model by substring', () => {
    const query = assetListQuery({ search: '499' });
    expect(query.params.slice(0, 5)).toEqual(['499%', '499%', '%499', '%499%', '%499%']);
    expect(query.sql).toContain('a.serial LIKE ?');
  });

  it('CAT-033: a 2-character search does not match a serial suffix', () => {
    const query = assetListQuery({ search: '49' });
    expect(query.params.slice(0, 4)).toEqual(['49%', '49%', '%49%', '%49%']);
    expect(query.sql.match(/a\.serial LIKE \?/g)).toHaveLength(1);
  });

  it('CAT-033: a 3-character search matches a serial suffix', () => {
    expect(assetListQuery({ search: ' 499 ' }).sql.match(/a\.serial LIKE \?/g)).toHaveLength(2);
  });

  it('CAT-033: the asset tag is not searched (scan input resolves tags, CTT-029)', () => {
    expect(assetListQuery({ search: 'AC-0007' }).sql).not.toMatch(/asset_tag(_key)? LIKE/);
  });

  it('CAT-033: LIKE wildcards in the search text are escaped', () => {
    expect(assetListQuery({ search: '5%_' }).params.slice(0, 3)).toEqual(['5\\%\\_%', '5\\%\\_%', '%5\\%\\_']);
  });
});
