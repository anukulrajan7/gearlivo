import { describe, expect, it } from 'vitest';
import { assetListQuery } from '../../src/core/queries/assets.sql.ts';

describe('asset list search', () => {
  it('CAT-033: business ID and tag match by prefix, serial by prefix or suffix, make and model by word', () => {
    const query = assetListQuery({ search: '499' });
    expect(query.params.slice(0, 6)).toEqual(['499%', '499%', '%499', '499%', '%499%', '%499%']);
    expect(query.sql).toContain('a.serial LIKE ?');
  });

  it('CAT-033: LIKE wildcards in the search text are escaped', () => {
    expect(assetListQuery({ search: '5%_' }).params.slice(0, 3)).toEqual(['5\\%\\_%', '5\\%\\_%', '%5\\%\\_']);
  });
});
