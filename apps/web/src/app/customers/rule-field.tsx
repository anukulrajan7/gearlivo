import { GST_STATES } from '@gearlivo/sdk';
import { Input, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, useT } from '@gearlivo/ui-web';
import { Controller, get } from 'react-hook-form';
import type { FieldPath, FieldValues, UseFormReturn } from 'react-hook-form';
import type { ComponentProps } from 'react';
import { FieldBlock, FieldError, errorIdOf } from '../form-field.tsx';

export function messageOf<V extends FieldValues>(form: UseFormReturn<V>, path: string): string | undefined {
  const entry: unknown = get(form.formState.errors, path);
  if (typeof entry !== 'object' || entry === null || !('message' in entry)) return undefined;
  return typeof entry.message === 'string' ? entry.message : undefined;
}

interface RuleFieldProps<V extends FieldValues> {
  readonly form: UseFormReturn<V>;
  readonly name: FieldPath<V>;
  readonly id: string;
  readonly label: string;
  readonly requirement?: 'required' | 'optional';
  readonly type?: ComponentProps<typeof Input>['type'];
  readonly autoComplete?: string;
  readonly help?: string;
  readonly readOnly?: boolean;
  // A rejection the server sent for this field (for example a taken employee ID) shows like a local one.
  readonly serverKey?: string | undefined;
}

// STD-WEB-23: the message is tied to its field by id; required and optional are written in words.
export function RuleField<V extends FieldValues>({ form, name, id, label, requirement, type, autoComplete, help, readOnly, serverKey }: RuleFieldProps<V>) {
  const messageKey = messageOf(form, name) ?? serverKey;
  const helpId = `${id}-help`;
  const describedBy = [help === undefined ? undefined : helpId, messageKey === undefined ? undefined : errorIdOf(id)].filter((part) => part !== undefined).join(' ');
  return (
    <FieldBlock>
      <Label htmlFor={id} {...(requirement === undefined ? {} : { requirement })}>
        {label}
      </Label>
      <Input
        id={id}
        {...(type === undefined ? {} : { type })}
        autoComplete={autoComplete ?? 'off'}
        invalid={messageKey !== undefined}
        {...(describedBy === '' ? {} : { describedBy })}
        {...(readOnly === true ? { readOnly: true } : {})}
        {...form.register(name)}
      />
      {help === undefined ? null : (
        <p id={helpId} className="text-caption text-muted-foreground">
          {help}
        </p>
      )}
      <FieldError fieldId={id} messageKey={messageKey} />
    </FieldBlock>
  );
}

interface StateFieldProps<V extends FieldValues> {
  readonly form: UseFormReturn<V>;
  readonly name: FieldPath<V>;
  readonly id: string;
  readonly label: string;
}

// CUR-048: the state is one of the GST table entries, so it is a choice and never free text.
export function StateField<V extends FieldValues>({ form, name, id, label }: StateFieldProps<V>) {
  const t = useT();
  const messageKey = messageOf(form, name);
  return (
    <FieldBlock>
      <Label htmlFor={id}>{label}</Label>
      <Controller
        control={form.control}
        name={name}
        render={({ field }) => (
          <Select
            value={typeof field.value === 'string' && field.value !== '' ? field.value : undefined}
            onValueChange={(value) => {
              field.onChange(value);
            }}
          >
            <SelectTrigger id={id} aria-invalid={messageKey === undefined ? undefined : true} aria-describedby={messageKey === undefined ? undefined : errorIdOf(id)} onBlur={field.onBlur}>
              <SelectValue placeholder={t('cur.form.chooseState')} />
            </SelectTrigger>
            <SelectContent>
              {GST_STATES.map((state) => (
                <SelectItem key={state.code} value={state.code}>
                  {state.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      />
      <FieldError fieldId={id} messageKey={messageKey} />
    </FieldBlock>
  );
}
