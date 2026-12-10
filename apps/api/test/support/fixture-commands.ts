import { err, ok } from '@gearlivo/domain';
import { z } from 'zod';
import { defineCommand } from '../../src/pipeline/define-command.ts';

export const fixtureTypes = ['test.effect.add', 'test.effect.offline', 'test.effect.read', 'test.rates.manage'] as const;

const addSchema = z.object({
  label: z.string().min(1),
  delayMs: z.number().int().min(0).optional(),
  failOutbox: z.boolean().optional(),
  rejectWith: z.enum(['STALE_STATE', 'INVALID_TRANSITION', 'RESERVATION_CONFLICT']).optional(),
});

const addRules = defineCommand({
  type: 'test.effect.add',
  permission: 'rental.createDraft',
  schemaVersion: 3,
  schema: addSchema,
  rules: async ({ tx, input, outbox, commandId }) => {
    const inserted = await tx.query<{ id: string }>(`INSERT INTO platform.test_effect (org_id, label) VALUES (nullif(current_setting('app.org_id', true), '')::uuid, $1) RETURNING id`, [input.label]);
    if (input.delayMs) await tx.query('SELECT pg_sleep($1)', [input.delayMs / 1000]);
    if (input.rejectWith) return err({ code: input.rejectWith, detail: `fixture rejected ${input.label}` });
    await outbox.add({ topic: input.failOutbox ? '' : 'test.effect.added', payload: { label: input.label }, idempotencyKey: commandId });
    return ok({ id: inserted.rows[0]?.id ?? '', label: input.label });
  },
});

const offlineRules = defineCommand({
  type: 'test.effect.offline',
  permission: 'rental.createDraft',
  schemaVersion: 1,
  schema: z.object({ label: z.string().min(1) }),
  rules: async ({ tx, input }) => {
    await tx.query(`INSERT INTO platform.test_effect (org_id, label) VALUES (nullif(current_setting('app.org_id', true), '')::uuid, $1)`, [input.label]);
    return ok({ label: input.label });
  },
});

// A deliberately buggy handler: no org_id filter. RLS must still keep it inside the session org (CMD-032).
const readRules = defineCommand({
  type: 'test.effect.read',
  permission: 'report.read',
  schemaVersion: 1,
  schema: z.object({}),
  rules: async ({ tx }) => {
    const { rows } = await tx.query<{ org_id: string; label: string }>('SELECT org_id, label FROM platform.test_effect ORDER BY seq');
    return ok({ rows: rows.map((r) => ({ org_id: r.org_id, label: r.label })) });
  },
});

// Guarded by a cell that depends on an organization setting: operations passes only with "operations can set rates" on (WSP-065).
const ratesRules = defineCommand({
  type: 'test.rates.manage',
  permission: 'pricePolicy.manage',
  schemaVersion: 1,
  schema: z.object({}),
  rules: () => Promise.resolve(ok({ managed: true })),
});

export const fixtureCommands = [addRules, offlineRules, readRules, ratesRules];
