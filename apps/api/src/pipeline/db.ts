import type pg from 'pg';

export type Tx = Pick<pg.PoolClient, 'query'>;

export interface OrgScope {
  orgId: string;
  userId: string;
}

// The only way tenant tables are reached (STD-API-30, STD-DB-05, CMD-032). set_config(..., true) is SET LOCAL.
export async function withOrgTx<T>(pool: pg.Pool, scope: OrgScope, fn: (tx: Tx) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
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
