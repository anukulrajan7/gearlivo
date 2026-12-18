import { createRoute, z } from '@hono/zod-openapi';
import type { OpenAPIHono } from '@hono/zod-openapi';
import { evidenceDownloadSchema, evidenceLimits, problemSchema } from '@gearlivo/contracts';
import type { Clock, PermissionKey, Role } from '@gearlivo/domain';
import type { CanContext } from '@gearlivo/domain';
import { HTTPException } from 'hono/http-exception';
import type pg from 'pg';
import type { AppEnv } from '../../pipeline/context.ts';
import { withOrgTx } from '../../pipeline/db.ts';
import type { StoragePort } from './ports.ts';

export interface EvidenceRouteDeps {
  pool: pg.Pool;
  storage: StoragePort;
  clock: Clock;
  can: (role: Role, permission: PermissionKey, context?: CanContext) => boolean;
}

const route = createRoute({
  method: 'get',
  path: '/v1/evidence/{evidence_id}/download',
  'x-route-kind': 'staff-read',
  request: { params: z.object({ evidence_id: z.uuid() }) },
  responses: {
    200: { description: 'A short-lived presigned GET URL for a stored evidence item (EVD-013).', content: { 'application/json': { schema: evidenceDownloadSchema } } },
    default: { description: 'Problem details (RFC 9457)', content: { 'application/problem+json': { schema: problemSchema } } },
  },
});

interface Row {
  status: string;
  storage_key: string;
  content_type: string;
  assigned: boolean;
}

// EVD-013, EVD-016: the row is read under the caller's own organization (RLS), so another org's id looks like a missing one.
// A role with no evidence.view at all is refused before the row lookup, so it sees 403 and never learns whether an id exists. The 403 is not audited, by design: a read is not a command.
// Only 'stored' items are served; anything else answers 404 so a half-uploaded or failed object is never reachable.
export function registerEvidenceReadRoute(app: OpenAPIHono<AppEnv>, deps: EvidenceRouteDeps): void {
  app.openapi(route, async (c) => {
    const { evidence_id: evidenceId } = c.req.valid('param');
    const actor = c.get('actor');

    if (!deps.can(actor.role, 'evidence.view', { satisfied: ['assigned'] })) throw new HTTPException(403);

    const row = await withOrgTx(deps.pool, { orgId: actor.orgId, userId: actor.userId }, async (tx) => {
      const { rows } = await tx.query<Row>(
        `SELECT e.status, e.storage_key, e.content_type,
                EXISTS (SELECT 1 FROM actions.smart_action a WHERE a.org_id = e.org_id AND a.id = e.action_id AND a.assignee_id = $2) AS assigned
           FROM evidence.evidence_item e WHERE e.org_id = $1 AND e.id = $3`,
        [actor.orgId, actor.userId, evidenceId],
      );
      return rows[0];
    });
    if (!row) throw new HTTPException(404);
    if (!deps.can(actor.role, 'evidence.view', { satisfied: row.assigned ? ['assigned'] : [] })) throw new HTTPException(403);
    if (row.status !== 'stored') throw new HTTPException(404);

    const url = await deps.storage.presignGet({ key: row.storage_key, contentType: row.content_type, expiresInSeconds: evidenceLimits.getUrlSeconds });
    c.header('cache-control', 'no-store');
    return c.json({ url, expires_at: new Date(deps.clock.now().getTime() + evidenceLimits.getUrlSeconds * 1000).toISOString(), content_type: row.content_type }, 200);
  });
}
