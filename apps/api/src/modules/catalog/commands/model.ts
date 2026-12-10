import { modelCreateSchema, modelUpdateSchema } from '@gearlivo/contracts';
import { modelNameKey, ok, validateSpecs } from '@gearlivo/domain';
import type { Category } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import { appendEvent, describeFields, fail, publish } from '../shared.ts';

interface ModelRow {
  id: string;
  category: Category;
  make: string;
  name: string;
  specs: Record<string, unknown>;
  extra_specs: { label: string; value: string }[];
  required_accessories: { name: string; quantity: number }[];
  archived_at: Date | null;
  row_version: number;
}

function snapshot(row: Pick<ModelRow, 'make' | 'name' | 'specs' | 'extra_specs' | 'required_accessories'> & { archived: boolean }): Record<string, unknown> {
  return { make: row.make, name: row.name, specs: row.specs, extra_specs: row.extra_specs, required_accessories: row.required_accessories, archived: row.archived };
}

export const modelCreate = defineCommand({
  type: 'model.create',
  permission: 'model.manage',
  schemaVersion: 1,
  schema: modelCreateSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    const specs = validateSpecs(input.category, { values: input.specs, extras: input.extra_specs });
    if (!specs.ok) return fail('VALIDATION_FAILED', describeFields(specs.error));

    const { rows } = await tx.query<{ id: string }>(
      `INSERT INTO catalog.model (org_id, category, make, name, name_key, specs, extra_specs, required_accessories, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8::jsonb, $9, $9)
       ON CONFLICT (org_id, category, name_key) DO NOTHING
       RETURNING id`,
      [
        actor.orgId,
        input.category,
        input.make,
        input.name,
        modelNameKey(input.make, input.name),
        JSON.stringify(input.specs),
        JSON.stringify(input.extra_specs),
        JSON.stringify(input.required_accessories),
        context.clock.now(),
      ],
    );
    const created = rows[0];
    if (!created) {
      const existing = await tx.query<{ id: string; make: string; name: string }>(
        'SELECT id, make, name FROM catalog.model WHERE org_id = $1 AND category = $2 AND name_key = $3',
        [actor.orgId, input.category, modelNameKey(input.make, input.name)],
      );
      const found = existing.rows[0];
      return fail('MODEL_DUPLICATE', found ? `Already exists as ${found.make} ${found.name} (${found.id})` : undefined);
    }

    const after = snapshot({ ...input, archived: false });
    await appendEvent(context, { subjectType: 'model', subjectId: created.id, kind: 'model_created', after: { category: input.category, ...after } });
    await publish(context, 'catalog.model.created', created.id, { model_id: created.id });
    return ok({ model_id: created.id, row_version: 1 });
  },
});

export const modelUpdate = defineCommand({
  type: 'model.update',
  permission: 'model.manage',
  schemaVersion: 1,
  schema: modelUpdateSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    const { rows } = await tx.query<ModelRow>(
      `SELECT id, category, make, name, specs, extra_specs, required_accessories, archived_at, row_version
         FROM catalog.model WHERE org_id = $1 AND id = $2 FOR UPDATE`,
      [actor.orgId, input.model_id],
    );
    const current = rows[0];
    if (!current) return fail('NOT_FOUND');
    if (current.row_version !== input.row_version) return fail('STALE_STATE');

    const next = {
      make: input.make ?? current.make,
      name: input.name ?? current.name,
      specs: input.specs ?? current.specs,
      extra_specs: input.extra_specs ?? current.extra_specs,
      required_accessories: input.required_accessories ?? current.required_accessories,
      archived: input.archived ?? current.archived_at !== null,
    };
    const checked = validateSpecs(current.category, { values: next.specs, extras: next.extra_specs });
    if (!checked.ok) return fail('VALIDATION_FAILED', describeFields(checked.error));

    const key = modelNameKey(next.make, next.name);
    const clash = await tx.query<{ id: string; make: string; name: string }>(
      'SELECT id, make, name FROM catalog.model WHERE org_id = $1 AND category = $2 AND name_key = $3 AND id <> $4',
      [actor.orgId, current.category, key, current.id],
    );
    const other = clash.rows[0];
    if (other) return fail('MODEL_DUPLICATE', `Already exists as ${other.make} ${other.name} (${other.id})`);

    const now = context.clock.now();
    const wasArchived = current.archived_at !== null;
    await tx.query(
      `UPDATE catalog.model
          SET make = $3, name = $4, name_key = $5, specs = $6::jsonb, extra_specs = $7::jsonb, required_accessories = $8::jsonb,
              archived_at = $9, row_version = row_version + 1, updated_at = $10
        WHERE org_id = $1 AND id = $2`,
      [
        actor.orgId,
        current.id,
        next.make,
        next.name,
        key,
        JSON.stringify(next.specs),
        JSON.stringify(next.extra_specs),
        JSON.stringify(next.required_accessories),
        next.archived ? (current.archived_at ?? now) : null,
        now,
      ],
    );

    let kind = 'model_updated';
    if (next.archived && !wasArchived) kind = 'model_archived';
    if (!next.archived && wasArchived) kind = 'model_restored';
    await appendEvent(context, { subjectType: 'model', subjectId: current.id, kind, before: snapshot({ ...current, archived: wasArchived }), after: snapshot(next) });
    await publish(context, `catalog.${kind.replace('_', '.')}`, current.id, { model_id: current.id });
    return ok({ model_id: current.id, row_version: current.row_version + 1 });
  },
});
