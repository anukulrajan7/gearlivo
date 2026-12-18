import { set, useForm } from 'react-hook-form';
import type { DefaultValues, FieldErrors, FieldValues, Resolver, UseFormReturn } from 'react-hook-form';
import type { FormErrors } from './customer-form-model.ts';

// STD-WEB-10: react-hook-form with the rules of the contract. The rules are plain functions (customer-form-model.ts) that return a copy key per field path; this resolver turns them into field errors.
export function useRuleForm<V extends FieldValues>(validate: (values: V) => FormErrors, defaultValues: DefaultValues<V>): UseFormReturn<V> {
  const resolver: Resolver<V> = (input) => {
    const flat = validate(input);
    const paths = Object.keys(flat);
    if (paths.length === 0) return { values: input, errors: {} };
    const errors: Record<string, unknown> = {};
    for (const path of paths) set(errors, path, { type: 'rule', message: flat[path] });
    return { values: {}, errors: errors as FieldErrors<V> };
  };
  return useForm<V>({ resolver, defaultValues, mode: 'onTouched', shouldFocusError: false });
}
