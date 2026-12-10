import type pg from 'pg';
import type { Role } from '@gearlivo/domain';
import { withOrgTx } from '../../pipeline/db.ts';
import type { Authenticator } from '../../pipeline/authenticator.ts';

// The token carries org and role for up to 300 s. The role is re-read from the member table on every request, so a role
// change applies from the next request (WSP-014) and a removed member is refused even if a token is still alive (WSP-015).
export function createLiveRoleAuthenticator(pool: pg.Pool, inner: Authenticator): Authenticator {
  return {
    async authenticate(request) {
      const actor = await inner.authenticate(request);
      if (!actor) return null;
      const role = await withOrgTx(pool, { orgId: actor.orgId, userId: actor.userId }, async (tx) => {
        const { rows } = await tx.query<{ role: Role }>(`SELECT role FROM identity.member WHERE user_id = $1 AND status = 'active'`, [actor.userId]);
        return rows[0]?.role;
      });
      return role ? { ...actor, role } : null;
    },
  };
}
