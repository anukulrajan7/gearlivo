import { specAttributesFor } from '@gearlivo/sdk';
import type { Category } from '@gearlivo/sdk';
import { Button, Icon, Input, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, useT } from '@gearlivo/ui-web';
import { Plus, X } from 'lucide-react';
import { FieldBlock, FieldError, errorIdOf } from './form-field.tsx';
import { maxExtraSpecs } from './specs.ts';
import type { ExtraSpecForm } from './specs.ts';

interface SpecFieldsProps {
  readonly idPrefix: string;
  readonly category: Category;
  readonly values: Readonly<Record<string, string>>;
  readonly onValuesChange: (next: Record<string, string>) => void;
  readonly extras: readonly ExtraSpecForm[];
  readonly onExtrasChange: (next: ExtraSpecForm[]) => void;
  readonly invalid: readonly string[];
  readonly readOnly?: boolean;
}

const invalidKey = 'common.form.error.invalid';

export function specFieldId(idPrefix: string, name: string): string {
  return `${idPrefix}-spec-${name}`;
}

// CAT-003 and CAT-S05: the fixed attributes of the category, then up to 10 labelled extras. Controlled, so the model editor and the
// unit editor each keep the values in their own form.
export function SpecFields({ idPrefix, category, values, onValuesChange, extras, onExtrasChange, invalid, readOnly = false }: SpecFieldsProps) {
  const t = useT();
  return (
    <div className="flex flex-col gap-4">
      {specAttributesFor(category).map(({ name, rule }) => {
        const id = specFieldId(idPrefix, name);
        const failed = invalid.includes(name);
        return (
          <FieldBlock key={name}>
            <Label htmlFor={id} requirement="optional">
              {t(`cat.spec.${name}`)}
            </Label>
            {rule.type === 'enum' ? (
              <Select
                value={values[name] === undefined || values[name] === '' ? '' : values[name]}
                disabled={readOnly}
                onValueChange={(next) => {
                  onValuesChange({ ...values, [name]: next });
                }}
              >
                <SelectTrigger id={id} aria-invalid={failed ? true : undefined} {...(failed ? { 'aria-describedby': errorIdOf(id) } : {})}>
                  <SelectValue placeholder={t('cat.spec.notSet')} />
                </SelectTrigger>
                <SelectContent>
                  {rule.options.map((option) => (
                    <SelectItem key={option} value={option}>
                      {t(`cat.spec.option.${option}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <Input
                id={id}
                value={values[name] ?? ''}
                readOnly={readOnly}
                inputMode={rule.type === 'text' ? 'text' : 'decimal'}
                invalid={failed}
                {...(failed ? { describedBy: errorIdOf(id) } : {})}
                onChange={(event) => {
                  onValuesChange({ ...values, [name]: event.target.value });
                }}
              />
            )}
            <FieldError fieldId={id} messageKey={failed ? invalidKey : undefined} />
          </FieldBlock>
        );
      })}
      {extras.map((extra, index) => (
        <div key={index} className="flex flex-wrap items-end gap-2">
          <FieldBlock>
            <Label htmlFor={`${idPrefix}-extra-label-${String(index)}`}>{t('cat.model.extraLabel')}</Label>
            <Input
              id={`${idPrefix}-extra-label-${String(index)}`}
              value={extra.label}
              readOnly={readOnly}
              maxLength={30}
              onChange={(event) => {
                onExtrasChange(extras.map((entry, at) => (at === index ? { ...entry, label: event.target.value } : entry)));
              }}
            />
          </FieldBlock>
          <FieldBlock>
            <Label htmlFor={`${idPrefix}-extra-value-${String(index)}`}>{t('cat.model.extraValue')}</Label>
            <Input
              id={`${idPrefix}-extra-value-${String(index)}`}
              value={extra.value}
              readOnly={readOnly}
              maxLength={60}
              onChange={(event) => {
                onExtrasChange(extras.map((entry, at) => (at === index ? { ...entry, value: event.target.value } : entry)));
              }}
            />
          </FieldBlock>
          {readOnly ? null : (
            <Button
              variant="outline"
              size="icon"
              aria-label={t('cat.model.removeSpec', { label: extra.label })}
              onClick={() => {
                onExtrasChange(extras.filter((_, at) => at !== index));
              }}
            >
              <Icon as={X} size={16} />
            </Button>
          )}
        </div>
      ))}
      {readOnly || extras.length >= maxExtraSpecs ? null : (
        <div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              onExtrasChange([...extras, { label: '', value: '' }]);
            }}
          >
            <Icon as={Plus} size={16} />
            {t('cat.model.addSpec')}
          </Button>
        </div>
      )}
    </div>
  );
}
