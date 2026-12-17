import { specAttributesFor } from '@gearlivo/sdk';
import type { AttributeRule, Category } from '@gearlivo/sdk';

export interface ExtraSpecForm {
  label: string;
  value: string;
}

export const maxExtraSpecs = 10;

function ruleAccepts(rule: AttributeRule, text: string): boolean {
  switch (rule.type) {
    case 'text':
      return text.length >= 1 && text.length <= rule.max;
    case 'integer':
      return /^\d+$/.test(text) && Number(text) >= rule.min && Number(text) <= rule.max;
    case 'decimal':
      return /^\d+(\.\d)?$/.test(text) && Number(text) >= rule.min && Number(text) <= rule.max;
    case 'enum':
      return rule.options.includes(text);
  }
}

// CAT-003: the same table the server validates with (domain), checked in the form so the person sees the field before the round trip.
// A blank value is "not given"; a value the rule refuses is named by its attribute.
export function invalidSpecs(category: Category, values: Readonly<Record<string, string>>): string[] {
  return specAttributesFor(category).flatMap(({ name, rule }) => {
    const text = (values[name] ?? '').trim();
    return text === '' || ruleAccepts(rule, text) ? [] : [name];
  });
}

// The typed payload value of each attribute: numbers for integer and decimal rules, the text for the rest. Blank values are left out.
export function specsPayload(category: Category, values: Readonly<Record<string, string>>): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  for (const { name, rule } of specAttributesFor(category)) {
    const text = (values[name] ?? '').trim();
    if (text === '') continue;
    payload[name] = rule.type === 'integer' || rule.type === 'decimal' ? Number(text) : text;
  }
  return payload;
}

export function specStrings(values: Readonly<Record<string, unknown>>): Record<string, string> {
  return Object.fromEntries(Object.entries(values).map(([name, value]) => [name, String(value)]));
}

export function extraSpecsPayload(extras: readonly ExtraSpecForm[]): { label: string; value: string }[] {
  return extras.map((extra) => ({ label: extra.label.trim(), value: extra.value.trim() })).filter((extra) => extra.label !== '' || extra.value !== '');
}
