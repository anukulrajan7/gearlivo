import { z } from 'zod';

// Payload shapes of the asset-catalog commands (spec section 5). Strict objects: an unknown key, such as
// business_id, state or label_code on update, is VALIDATION_FAILED (CAT-012).

const uuid = z.uuid();
const rowVersion = z.number().int().min(1);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const catalogCategories = ['laptop', 'desktop', 'monitor', 'accessory'] as const;

const extraSpec = z.strictObject({ label: z.string().min(1).max(30), value: z.string().min(1).max(60) });
const requiredAccessory = z.strictObject({ name: z.string().trim().min(1).max(40), quantity: z.number().int().min(1).max(9) });

const specValues = z.record(z.string(), z.unknown());
const extraSpecs = z.array(extraSpec).max(10);
const requiredAccessories = z.array(requiredAccessory).max(12);

export const modelCreateSchema = z.strictObject({
  category: z.enum(catalogCategories),
  make: z.string().trim().min(1).max(60),
  name: z.string().trim().min(1).max(80),
  specs: specValues.default({}),
  extra_specs: extraSpecs.default([]),
  required_accessories: requiredAccessories.default([]),
});

export const modelUpdateSchema = z.strictObject({
  model_id: uuid,
  row_version: rowVersion,
  make: z.string().trim().min(1).max(60).optional(),
  name: z.string().trim().min(1).max(80).optional(),
  specs: specValues.optional(),
  extra_specs: extraSpecs.optional(),
  required_accessories: requiredAccessories.optional(),
  archived: z.boolean().optional(),
});

export const assetCreateSchema = z.strictObject({
  model_id: uuid,
  serial: z.string().min(1).max(128),
  condition_grade: z.enum(['A', 'B', 'C', 'D']),
  initial_state: z.enum(['available', 'inspection', 'repair']),
  purchase_date: isoDate.optional(),
  purchase_cost_paise: z.number().int().optional(),
  warranty_end: isoDate.optional(),
  asset_tag: z.string().optional(),
});

export const assetUpdateSchema = z.strictObject({
  asset_id: uuid,
  row_version: rowVersion,
  condition_grade: z.enum(['A', 'B', 'C', 'D']).optional(),
  purchase_date: isoDate.optional(),
  purchase_cost_paise: z.number().int().optional(),
  warranty_end: isoDate.optional(),
  specs: specValues.optional(),
  extra_specs: extraSpecs.optional(),
  asset_tag: z.string().nullable().optional(),
});

export const retireReasons = ['end_of_life', 'sold', 'written_off', 'unrepairable'] as const;

export const assetRetireSchema = z.strictObject({
  asset_id: uuid,
  row_version: rowVersion,
  reason: z.enum(retireReasons),
});

export const assetMarkLostSchema = z.strictObject({
  asset_id: uuid,
  row_version: rowVersion,
  note: z.string().optional(),
});

export const assetMarkFoundSchema = z.strictObject({
  asset_id: uuid,
  row_version: rowVersion,
});

export const labelLayouts = ['a4_sheet_24', 'single_50x25'] as const;

export const labelGenerateSchema = z.strictObject({
  asset_ids: z.array(uuid).min(1).max(60),
  layout: z.enum(labelLayouts),
  start_position: z.number().int().min(1).max(24).optional(),
});

export type ModelCreate = z.output<typeof modelCreateSchema>;
export type ModelUpdate = z.output<typeof modelUpdateSchema>;
export type AssetCreate = z.output<typeof assetCreateSchema>;
export type AssetUpdate = z.output<typeof assetUpdateSchema>;
export type AssetRetire = z.output<typeof assetRetireSchema>;
export type AssetMarkLost = z.output<typeof assetMarkLostSchema>;
export type AssetMarkFound = z.output<typeof assetMarkFoundSchema>;
export type LabelGenerate = z.output<typeof labelGenerateSchema>;
