import { err, ok } from './result.ts';
import type { Err, Ok } from './result.ts';

export const CATEGORIES = ['laptop', 'desktop', 'monitor', 'accessory'] as const;
export type Category = (typeof CATEGORIES)[number];

export interface FieldError {
  readonly field: string;
  readonly code: 'VALIDATION_FAILED';
}

export type AttributeRule =
  | { readonly type: 'text'; readonly max: number }
  | { readonly type: 'integer'; readonly min: number; readonly max: number }
  | { readonly type: 'decimal'; readonly min: number; readonly max: number }
  | { readonly type: 'enum'; readonly options: readonly string[] };

const CPU: AttributeRule = { type: 'text', max: 60 };
const RAM: AttributeRule = { type: 'integer', min: 1, max: 2048 };
const STORAGE_GB: AttributeRule = { type: 'integer', min: 1, max: 65535 };
const STORAGE_TYPE: AttributeRule = { type: 'enum', options: ['ssd', 'hdd'] };
const SCREEN_INCH: AttributeRule = { type: 'decimal', min: 7, max: 20 };
const RESOLUTION: AttributeRule = { type: 'text', max: 20 };

// CAT-003 attribute table.
const ATTRIBUTES: Record<Category, Readonly<Record<string, AttributeRule>>> = {
  laptop: { cpu: CPU, ram_gb: RAM, storage_gb: STORAGE_GB, storage_type: STORAGE_TYPE, screen_inch: SCREEN_INCH, screen_resolution: RESOLUTION },
  desktop: { cpu: CPU, ram_gb: RAM, storage_gb: STORAGE_GB, storage_type: STORAGE_TYPE, gpu: { type: 'text', max: 60 } },
  monitor: { screen_inch: SCREEN_INCH, screen_resolution: RESOLUTION, panel: { type: 'text', max: 20 }, ports: { type: 'text', max: 60 } },
  accessory: {
    kind: { type: 'enum', options: ['charger', 'adapter', 'bag', 'cable', 'dock', 'peripheral', 'other'] },
    description: { type: 'text', max: 60 },
  },
};

// The attribute names of a category in table order, with the rule each value must meet. Forms read this, so UI and server validate one table.
export function specAttributesFor(category: Category): readonly { readonly name: string; readonly rule: AttributeRule }[] {
  return Object.entries(ATTRIBUTES[category]).map(([name, rule]) => ({ name, rule }));
}

export const MAX_EXTRA_SPECS = 10;

export interface ExtraSpec {
  readonly label: string;
  readonly value: string;
}

export interface SpecInput {
  readonly values: Readonly<Record<string, unknown>>;
  readonly extras: readonly ExtraSpec[];
}

function isValid(rule: AttributeRule, value: unknown): boolean {
  switch (rule.type) {
    case 'text':
      return typeof value === 'string' && value.length >= 1 && value.length <= rule.max;
    case 'integer':
      return typeof value === 'number' && Number.isInteger(value) && value >= rule.min && value <= rule.max;
    case 'decimal':
      return (
        typeof value === 'number' &&
        Number.isFinite(value) &&
        value >= rule.min &&
        value <= rule.max &&
        Math.abs(value * 10 - Math.round(value * 10)) < 1e-9
      );
    case 'enum':
      return typeof value === 'string' && rule.options.includes(value);
  }
}

function inRange(text: string, max: number): boolean {
  return text.length >= 1 && text.length <= max;
}

export function validateSpecs(category: Category, input: SpecInput): Ok<SpecInput> | Err<readonly FieldError[]> {
  const rules = ATTRIBUTES[category];
  const errors: FieldError[] = [];
  for (const [name, value] of Object.entries(input.values)) {
    const rule = rules[name];
    if (rule === undefined || !isValid(rule, value)) errors.push({ field: name, code: 'VALIDATION_FAILED' });
  }
  if (input.extras.length > MAX_EXTRA_SPECS) errors.push({ field: 'extras', code: 'VALIDATION_FAILED' });
  input.extras.forEach((extra, index) => {
    if (!inRange(extra.label, 30)) errors.push({ field: `extras.${String(index)}.label`, code: 'VALIDATION_FAILED' });
    if (!inRange(extra.value, 60)) errors.push({ field: `extras.${String(index)}.value`, code: 'VALIDATION_FAILED' });
  });
  return errors.length === 0 ? ok(input) : err(errors);
}
