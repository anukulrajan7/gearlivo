import type pg from 'pg';

export type Tx = Pick<pg.PoolClient, 'query'>;

export interface OrgScope {
  orgId: string;
  userId: string;
}

// The only way tenant tables are reached (STD-API-30, STD-DB-05, CMD-032). set_config(..., true) is SET LOCAL.
// `snapshot` is for reads made of several statements: they all see one moment, and a write fails.
export async function withOrgTx<T>(pool: pg.Pool, scope: OrgScope, fn: (tx: Tx) => Promise<T>, mode: 'read-write' | 'snapshot' = 'read-write'): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query(mode === 'snapshot' ? 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY' : 'BEGIN');
    await client.query(`SELECT set_config('app.org_id', $1, true), set_config('app.user_id', $2, true)`, [scope.orgId, scope.userId]);
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
