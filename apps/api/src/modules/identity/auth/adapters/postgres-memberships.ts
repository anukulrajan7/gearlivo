import type pg from 'pg';
import type { Role } from '@gearlivo/domain';
import type { MembershipLookup } from '../ports.ts';

interface MembershipRow {
  result_org_id: string;
  result_role: Role;
  result_bound: boolean;
}

/**
 * The org and role for a token, read from our own member table (ADR-0006 amended 2026-12-10).
 * Before any organization is known the read goes through identity.find_active_memberships (SECURITY DEFINER, read-only, one user).
 * The first token of a session binds it to an organization (identity.session_org, an RLS-respecting insert),
 * so removing a member can end exactly their sessions of that organization (WSP-015).
 */
export function createPostgresMemberships(pool: pg.Pool): MembershipLookup {
  return {
    async findActiveMembership({ userId, sessionId }) {
      const { rows } = await pool.query<MembershipRow>('SELECT result_org_id, result_role, result_bound FROM identity.find_active_memberships($1, $2)', [userId, sessionId]);
      const chosen = rows.find((row) => row.result_bound) ?? rows[0];
      if (!chosen) return undefined;
      if (!chosen.result_bound) {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          await client.query(`SELECT set_config('app.org_id', $1, true), set_config('app.user_id', $2, true)`, [chosen.result_org_id, userId]);
          await client.query('INSERT INTO identity.session_org (org_id, session_id, user_id) VALUES ($1, $2, $3) ON CONFLICT (session_id) DO NOTHING', [chosen.result_org_id, sessionId, userId]);
          await client.query('COMMIT');
        } catch (error) {
          await client.query('ROLLBACK').catch(() => undefined);
          throw error;
        } finally {
          client.release();
        }
      }
      return { orgId: chosen.result_org_id, role: chosen.result_role };
    },
  };
}
