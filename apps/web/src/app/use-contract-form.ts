import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import type { DefaultValues, FieldValues, UseFormReturn } from 'react-hook-form';
import type { z } from 'zod';

// DST-058: the error summary takes focus after a failed submit, so the form must not also focus the first invalid field.
// STD-WEB-10 and STD-WEB-11: the form uses the zod schema from packages/contracts, every field has a default, rules live in the schema.
// `values` is for a form over synced data: when the replica row changes, fields the person has not touched follow it and edited fields stay.
export function useContractForm<S extends z.ZodType<FieldValues, FieldValues>>(
  schema: S,
  defaultValues: DefaultValues<z.input<S>>,
  values?: z.input<S>,
): UseFormReturn<z.input<S>, unknown, z.output<S>> {
  return useForm<z.input<S>, unknown, z.output<S>>({
    resolver: zodResolver(schema),
    defaultValues,
    ...(values === undefined ? {} : { values, resetOptions: { keepDirtyValues: true } }),
    mode: 'onTouched',
    shouldFocusError: false,
  });
}

const issueKeys: Readonly<Record<string, string>> = {
  too_small: 'common.form.error.required',
  too_big: 'common.form.error.tooLong',
  invalid_format: 'common.form.error.format',
  invalid_type: 'common.form.error.required',
  invalid_value: 'common.form.error.invalid',
};

// Contract messages are English text for the server. The screen shows its own copy by the zod issue type.
export function fieldErrorKey(type: string | undefined): string {
  return (type === undefined ? undefined : issueKeys[type]) ?? 'common.form.error.invalid';
}
