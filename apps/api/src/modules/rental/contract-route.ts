import { createRoute, z } from '@hono/zod-openapi';
import type { OpenAPIHono } from '@hono/zod-openapi';
import { contractDownloadSchema, contractUrlSeconds, problemSchema } from '@gearlivo/contracts';
import type { CanContext, Clock, PermissionKey, Role } from '@gearlivo/domain';
import { HTTPException } from 'hono/http-exception';
import type pg from 'pg';
import type { AppEnv } from '../../pipeline/context.ts';
import { withOrgTx } from '../../pipeline/db.ts';
import type { StoragePort } from '../evidence/index.ts';

export interface ContractRouteDeps {
  pool: pg.Pool;
  storage: StoragePort;
  clock: Clock;
  can: (role: Role, permission: PermissionKey, context?: CanContext) => boolean;
}

const route = createRoute({
  method: 'get',
  path: '/v1/rentals/{rental_id}/contract',
  'x-route-kind': 'staff-read',
  request: { params: z.object({ rental_id: z.uuid() }) },
  responses: {
    200: { description: 'A short-lived presigned GET URL for the stored contract PDF (GP-035).', content: { 'application/json': { schema: contractDownloadSchema } } },
    default: { description: 'Problem details (RFC 9457)', content: { 'application/problem+json': { schema: problemSchema } } },
  },
});

interface Row {
  terms_version: string;
  storage_key: string;
  sha256: Buffer;
  byte_size: string;
  rendered_at: Date;
}

// GP-035: the PDF is made by the worker after reserve (S2-T10). Until a contract_document row exists the answer is 404, never a half-made file.
// The row is read under the caller's own organization (RLS), so another org's rental looks missing. A role without contract.read (warehouse, technician: the PDF carries money, GP-S05) is refused first (403).
// When a rental has more than one document (a later terms version), the newest is served.
export function registerContractReadRoute(app: OpenAPIHono<AppEnv>, deps: ContractRouteDeps): void {
  app.openapi(route, async (c) => {
    const { rental_id: rentalId } = c.req.valid('param');
    const actor = c.get('actor');

    if (!deps.can(actor.role, 'contract.read')) throw new HTTPException(403);

    const row = await withOrgTx(deps.pool, { orgId: actor.orgId, userId: actor.userId }, async (tx) => {
      const { rows } = await tx.query<Row>(
        `SELECT terms_version, storage_key, sha256, byte_size::text AS byte_size, rendered_at
           FROM rental.contract_document WHERE org_id = $1 AND rental_id = $2 ORDER BY rendered_at DESC, id DESC LIMIT 1`,
        [actor.orgId, rentalId],
      );
      return rows[0];
    });
    if (!row) throw new HTTPException(404);

    const url = await deps.storage.presignGet({ key: row.storage_key, contentType: 'application/pdf', expiresInSeconds: contractUrlSeconds });
    c.header('cache-control', 'no-store');
    return c.json(
      {
        url,
        expires_at: new Date(deps.clock.now().getTime() + contractUrlSeconds * 1000).toISOString(),
        content_type: 'application/pdf' as const,
        terms_version: row.terms_version,
        sha256: row.sha256.toString('hex'),
        byte_size: Number(row.byte_size),
        rendered_at: row.rendered_at.toISOString(),
      },
      200,
    );
  });
}
