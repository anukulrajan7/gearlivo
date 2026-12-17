import { catalogCategories, modelCreateSchema, modelUpdateSchema } from '@gearlivo/contracts';
import type { Category, ModelDetail } from '@gearlivo/sdk';
import { Button, DisabledReason, Icon, Input, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, useT } from '@gearlivo/ui-web';
import { Plus, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Controller, useFieldArray } from 'react-hook-form';
import { z } from 'zod';
import { ErrorSummary, FieldBlock, FieldError, errorIdOf, useFocusErrorSummary } from './form-field.tsx';
import type { SummaryItem } from './form-field.tsx';
import { GatedPrimary } from './gated-primary.tsx';
import { SpecFields } from './spec-fields.tsx';
import { extraSpecsPayload, invalidSpecs, specStrings, specsPayload } from './specs.ts';
import type { ExtraSpecForm } from './specs.ts';
import { useAction } from './use-action.ts';
import { useCommandGate } from './use-command-gate.ts';
import { fieldErrorKey, useContractForm } from './use-contract-form.ts';
import type { Failure } from './errors.ts';

interface AccessoryForm {
  name: string;
  quantity: string;
}

const maxAccessories = 12;
const specIdPrefix = 'model';
const invalidKey = 'common.form.error.invalid';

const categoryValues: readonly string[] = catalogCategories;

function isCategory(value: string): value is Category {
  return categoryValues.includes(value);
}

interface FormInput {
  category: string;
  make: string;
  name: string;
  specs: Record<string, string>;
  extra_specs: ExtraSpecForm[];
  required_accessories: AccessoryForm[];
}

function accessoriesPayload(accessories: readonly AccessoryForm[]): { name: string; quantity: number }[] {
  return accessories.filter((entry) => entry.name.trim() !== '').map((entry) => ({ name: entry.name.trim(), quantity: Number(entry.quantity) }));
}

const inputShape = z.object({
  category: z.string().min(1),
  make: z.string(),
  name: z.string(),
  specs: z.record(z.string(), z.string()),
  extra_specs: z.array(z.object({ label: z.string(), value: z.string() })),
  required_accessories: z.array(z.object({ name: z.string(), quantity: z.string() })),
});

// CAT-003: the attribute table is checked with the form, then the contract schema from packages/contracts checks the payload (STD-WEB-11).
function withSpecChecks(shape: typeof inputShape) {
  return shape.superRefine((values, context) => {
    if (!isCategory(values.category)) return;
    for (const name of invalidSpecs(values.category, values.specs)) context.addIssue({ code: 'custom', path: ['specs', name], message: name });
  });
}

function createSchema() {
  return withSpecChecks(inputShape)
    .transform((values): z.input<typeof modelCreateSchema> => ({
      category: isCategory(values.category) ? values.category : 'laptop',
      make: values.make,
      name: values.name,
      specs: isCategory(values.category) ? specsPayload(values.category, values.specs) : {},
      extra_specs: extraSpecsPayload(values.extra_specs),
      required_accessories: accessoriesPayload(values.required_accessories),
    }))
    .pipe(modelCreateSchema);
}

function updateSchema(model: ModelDetail) {
  return withSpecChecks(inputShape)
    .transform((values): z.input<typeof modelUpdateSchema> => ({
      model_id: model.id,
      row_version: model.rowVersion,
      make: values.make,
      name: values.name,
      specs: isCategory(values.category) ? specsPayload(values.category, values.specs) : {},
      extra_specs: extraSpecsPayload(values.extra_specs),
      required_accessories: accessoriesPayload(values.required_accessories),
    }))
    .pipe(modelUpdateSchema);
}

function defaultsOf(model: ModelDetail | undefined): FormInput {
  if (model === undefined) return { category: 'laptop', make: '', name: '', specs: {}, extra_specs: [], required_accessories: [] };
  return {
    category: model.category,
    make: model.make,
    name: model.name,
    specs: specStrings(model.specs),
    extra_specs: model.extraSpecs.map((extra) => ({ ...extra })),
    required_accessories: model.requiredAccessories.map((entry) => ({ name: entry.name, quantity: String(entry.quantity) })),
  };
}

const ids = { category: 'model-category', make: 'model-make', name: 'model-name', accessories: 'model-accessories' } as const;

export interface ModelFormProps {
  readonly model: ModelDetail | undefined;
  readonly readOnly: boolean;
  readonly onCreated: (modelId: string) => void;
}

function failureParams(failure: Failure, make: string, name: string): Record<string, string> {
  return { model: `${make} ${name}`.trim(), detail: failure.problem?.detail ?? '' };
}

// CAT-S05: category sets the attribute fields; the category is chosen once and then fixed (model.update has no category).
// Saving waits for the replica row before it reports success (CMD-014).
export function ModelForm({ model, readOnly, onCreated }: ModelFormProps) {
  const t = useT();
  const editing = model !== undefined;
  const save = useAction(editing ? 'model.update' : 'model.create');
  const archive = useAction('model.update');
  const gate = useCommandGate(save.handle, 'model.manage');
  const archiveGate = useCommandGate(archive.handle, 'model.manage');
  const schema = useMemo(() => (model === undefined ? createSchema() : updateSchema(model)), [model]);
  const form = useContractForm(schema, defaultsOf(model));
  const accessories = useFieldArray({ control: form.control, name: 'required_accessories' });
  const [summary, setSummary] = useState<readonly SummaryItem[]>([]);
  const [saved, setSaved] = useState(false);
  const [created, setCreated] = useState<string | undefined>(undefined);
  const summaryRef = useRef<HTMLDivElement>(null);
  useFocusErrorSummary(summary, summaryRef);
  const category = form.watch('category');
  const errors = form.formState.errors;
  const invalidSpecNames = Object.keys(errors.specs ?? {});

  useEffect(() => {
    if (created !== undefined && save.handle.state?.status === 'synced') onCreated(created);
  }, [created, save.handle.state?.status, onCreated]);

  const submit = form.handleSubmit(
    async (payload) => {
      setSummary([]);
      setSaved(false);
      if (!gate.allowed || readOnly) return;
      const outcome = await save.run(payload);
      if (outcome.kind !== 'committed') return;
      if (editing) setSaved(true);
      else if (typeof outcome.result?.['model_id'] === 'string') setCreated(outcome.result['model_id']);
    },
    (invalid) => {
      const items: SummaryItem[] = [];
      if (invalid.category) items.push({ id: ids.category, label: t('cat.model.category'), messageKey: fieldErrorKey(invalid.category.type) });
      if (invalid.make) items.push({ id: ids.make, label: t('cat.model.make'), messageKey: fieldErrorKey(invalid.make.type) });
      if (invalid.name) items.push({ id: ids.name, label: t('cat.model.name'), messageKey: fieldErrorKey(invalid.name.type) });
      for (const name of Object.keys(invalid.specs ?? {})) items.push({ id: `model-spec-${name}`, label: t(`cat.spec.${name}`), messageKey: invalidKey });
      if (invalid.required_accessories) items.push({ id: ids.accessories, label: t('cat.model.accessories'), messageKey: invalidKey });
      setSummary(items);
    },
  );

  async function setArchived(archived: boolean): Promise<void> {
    if (model === undefined || !archiveGate.allowed || form.formState.isDirty) return;
    const outcome = await archive.run({ model_id: model.id, row_version: model.rowVersion, archived });
    if (outcome.kind === 'committed') setSaved(true);
  }

  const synced = saved && save.handle.state?.status === 'synced';
  const archivedSynced = saved && archive.handle.state?.status === 'synced';
  const failure = save.failure ?? archive.failure;
  const saving = save.saving || archive.saving || created !== undefined;
  const archiveReason = form.formState.isDirty ? 'cat.model.archiveDirty' : archiveGate.reasonKey;
  const categoryError = errors.category;
  const makeError = errors.make;
  const nameError = errors.name;

  return (
    <form
      className="flex max-w-[45rem] flex-col gap-4"
      noValidate
      onSubmit={(event) => {
        void submit(event);
      }}
    >
      {readOnly ? <p className="text-body text-muted-foreground">{t('cat.model.readOnly')}</p> : null}
      {model?.archived === true ? <p className="text-body text-muted-foreground">{t('cat.model.archivedNote')}</p> : null}
      <ErrorSummary items={summary} summaryRef={summaryRef} />
      <FieldBlock>
        <Label htmlFor={ids.category} requirement="required">
          {t('cat.model.category')}
        </Label>
        <Controller
          control={form.control}
          name="category"
          render={({ field }) => (
            <Select
              value={field.value}
              disabled={editing || readOnly}
              onValueChange={(next) => {
                field.onChange(next);
                form.setValue('specs', {});
              }}
            >
              <SelectTrigger id={ids.category} {...(categoryError === undefined ? {} : { 'aria-invalid': true, 'aria-describedby': errorIdOf(ids.category) })}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {catalogCategories.map((value) => (
                  <SelectItem key={value} value={value}>
                    {t(`cat.category.${value}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
        {editing ? <p className="text-caption text-muted-foreground">{t('cat.model.categoryLocked')}</p> : null}
        <FieldError fieldId={ids.category} messageKey={categoryError === undefined ? undefined : fieldErrorKey(categoryError.type)} />
      </FieldBlock>
      <FieldBlock>
        <Label htmlFor={ids.make} requirement="required">
          {t('cat.model.make')}
        </Label>
        <Input id={ids.make} readOnly={readOnly} invalid={makeError !== undefined} {...(makeError === undefined ? {} : { describedBy: errorIdOf(ids.make) })} {...form.register('make')} />
        <FieldError fieldId={ids.make} messageKey={makeError === undefined ? undefined : fieldErrorKey(makeError.type)} />
      </FieldBlock>
      <FieldBlock>
        <Label htmlFor={ids.name} requirement="required">
          {t('cat.model.name')}
        </Label>
        <Input id={ids.name} readOnly={readOnly} invalid={nameError !== undefined} {...(nameError === undefined ? {} : { describedBy: errorIdOf(ids.name) })} {...form.register('name')} />
        <FieldError fieldId={ids.name} messageKey={nameError === undefined ? undefined : fieldErrorKey(nameError.type)} />
      </FieldBlock>
      <fieldset className="flex flex-col gap-4">
        <legend className="mb-2 text-title-section">{t('cat.model.specsHeading')}</legend>
        {isCategory(category) ? (
          <Controller
            control={form.control}
            name="specs"
            render={({ field }) => (
              <Controller
                control={form.control}
                name="extra_specs"
                render={({ field: extras }) => (
                  <SpecFields
                    idPrefix={specIdPrefix}
                    category={category}
                    values={field.value}
                    onValuesChange={(next) => {
                      field.onChange(next);
                    }}
                    extras={extras.value}
                    onExtrasChange={(next) => {
                      extras.onChange(next);
                    }}
                    invalid={invalidSpecNames}
                    readOnly={readOnly}
                  />
                )}
              />
            )}
          />
        ) : null}
      </fieldset>
      <fieldset id={ids.accessories} tabIndex={-1} className="flex flex-col gap-2 outline-none">
        <legend className="mb-2 text-title-section">{t('cat.model.accessories')}</legend>
        <p className="text-caption text-muted-foreground">{t('cat.model.accessoriesHelp')}</p>
        {accessories.fields.length === 0 ? <p className="text-body text-muted-foreground">{t('cat.model.accessoryNone')}</p> : null}
        {accessories.fields.map((entry, index) => (
          <div key={entry.id} className="flex flex-wrap items-end gap-2">
            <FieldBlock>
              <Label htmlFor={`model-accessory-name-${String(index)}`}>{t('cat.model.accessoryName')}</Label>
              <Input id={`model-accessory-name-${String(index)}`} readOnly={readOnly} maxLength={40} {...form.register(`required_accessories.${String(index) as `${number}`}.name`)} />
            </FieldBlock>
            <FieldBlock>
              <Label htmlFor={`model-accessory-quantity-${String(index)}`}>{t('cat.model.accessoryQuantity')}</Label>
              <Input
                id={`model-accessory-quantity-${String(index)}`}
                readOnly={readOnly}
                inputMode="numeric"
                className="w-20"
                {...form.register(`required_accessories.${String(index) as `${number}`}.quantity`)}
              />
            </FieldBlock>
            {readOnly ? null : (
              <Button
                variant="outline"
                size="icon"
                aria-label={t('cat.model.removeAccessory', { name: form.getValues(`required_accessories.${String(index) as `${number}`}.name`) })}
                onClick={() => {
                  accessories.remove(index);
                }}
              >
                <Icon as={X} size={16} />
              </Button>
            )}
          </div>
        ))}
        {readOnly || accessories.fields.length >= maxAccessories ? null : (
          <div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                accessories.append({ name: '', quantity: '1' });
              }}
            >
              <Icon as={Plus} size={16} />
              {t('cat.model.addAccessory')}
            </Button>
          </div>
        )}
      </fieldset>
      <p className="text-caption text-muted-foreground">{t('cat.model.changeNote')}</p>
      {failure === undefined ? null : (
        <p role="alert" className="text-caption text-danger-subtle-foreground">
          {t(failure.copyKey, failureParams(failure, form.getValues('make'), form.getValues('name')))}
        </p>
      )}
      <div role="status" aria-live="polite" className="text-body">
        {synced || archivedSynced ? t('cat.model.saved') : ''}
      </div>
      {readOnly ? null : (
        <div className="flex flex-wrap items-center gap-2">
          <GatedPrimary type="submit" reasonKey={gate.reasonKey} pendingLabel={saving ? t('cmd.status.pending.saving') : undefined}>
            {t('cat.model.save')}
          </GatedPrimary>
          {model === undefined ? null : (
            <DisabledReason variant="summary" disabled={archiveReason !== undefined}>
              <DisabledReason.Target>
                <Button
                  variant="outline"
                  onClick={() => {
                    void setArchived(!model.archived);
                  }}
                >
                  {t(model.archived ? 'cat.model.restore' : 'cat.model.archive')}
                </Button>
              </DisabledReason.Target>
              <DisabledReason.Text>{archiveReason === undefined ? '' : t(archiveReason)}</DisabledReason.Text>
            </DisabledReason>
          )}
        </div>
      )}
    </form>
  );
}
