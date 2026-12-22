import type pg from 'pg';
import { withOrgTx } from '../../pipeline/db.ts';
import type { OrgScope, Tx } from '../../pipeline/db.ts';

export function withReadOnlyOrgTx<T>(pool: pg.Pool, scope: OrgScope, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return withOrgTx(pool, scope, fn, 'snapshot');
}
