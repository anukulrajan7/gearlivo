import { assetCreateSchema, assetUpdateSchema } from '@gearlivo/contracts';
import { modelListQuery, selectModelList, serialClashQuery } from '@gearlivo/sdk';
import type { AssetDetail, Category, ModelListItem } from '@gearlivo/sdk';
import { useCan, useQuery } from '@gearlivo/sdk/react';
import { Button, ConfirmDangerous, Input, Label, RadioGroup, RadioGroupItem, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, StateBadge, useT } from '@gearlivo/ui-web';
import { Link, useBlocker } from '@tanstack/react-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Controller } from 'react-hook-form';
import { z } from 'zod';
import { ErrorSummary, FieldBlock, FieldError, errorIdOf, useFocusErrorSummary } from './form-field.tsx';
import type { SummaryItem } from './form-field.tsx';
import { GatedPrimary } from './gated-primary.tsx';
import { paiseToRupees, rupeesToPaise } from './money.ts';
import { SpecFields } from './spec-fields.tsx';
import { extraSpecsPayload, invalidSpecs, specStrings, specsPayload } from './specs.ts';
import type { ExtraSpecForm } from './specs.ts';
import { useAction } from './use-action.ts';
import { gradeGroup } from './state-groups.ts';
import { useCommandGate } from './use-command-gate.ts';
import { fieldErrorKey, useContractForm } from './use-contract-form.ts';

const grades = ['A', 'B', 'C', 'D'] as const;
const invalidKey = 'common.form.error.invalid';
const formatKey = 'common.form.error.format';
const specIdPrefix = 'asset';
const startingStates = ['available', 'inspection', 'repair'] as const;

const inputShape = z.object({
  model_id: z.string(),
  serial: z.string(),
  condition_grade: z.string(),
  initial_state: z.string(),
  purchase_date: z.string(),
  purchase_cost_paise: z.string(),
  warranty_end: z.string(),
  asset_tag: z.string(),
  specs: z.record(z.string(), z.string()),
  extra_specs: z.array(z.object({ label: z.string(), value: z.string() })),
});

interface FormInput {
  model_id: string;
  serial: string;
  condition_grade: string;
  initial_state: string;
  purchase_date: string;
  // Typed as rupees; the schema turns it into integer paise before the contract sees it.
  purchase_cost_paise: string;
  warranty_end: string;
  asset_tag: string;
  specs: Record<string, string>;
  extra_specs: ExtraSpecForm[];
}

type Inputs = z.infer<typeof inputShape>;

// The radio groups emit only listed values, so the fallback is unreachable from the screen; the contract schema still checks the payload.
function pick<T extends string>(list: readonly T[], value: string, fallback: T): T {
  return list.find((entry) => entry === value) ?? fallback;
}

function given(value: string): string | undefined {
  return value.trim() === '' ? undefined : value.trim();
}

function money(values: Inputs, canSeeCost: boolean): { purchase_cost_paise?: number } {
  const paise = canSeeCost ? rupeesToPaise(values.purchase_cost_paise) : undefined;
  return paise === undefined ? {} : { purchase_cost_paise: paise };
}

function createSchema(canSeeCost: boolean) {
  return inputShape
    .transform((values): z.input<typeof assetCreateSchema> => ({
      model_id: values.model_id,
      serial: values.serial.trim(),
      condition_grade: pick(grades, values.condition_grade, 'A'),
      initial_state: pick(startingStates, values.initial_state, 'available'),
      ...(given(values.purchase_date) === undefined ? {} : { purchase_date: values.purchase_date.trim() }),
      ...money(values, canSeeCost),
      ...(given(values.warranty_end) === undefined ? {} : { warranty_end: values.warranty_end.trim() }),
      ...(given(values.asset_tag) === undefined ? {} : { asset_tag: values.asset_tag.trim() }),
    }))
    .pipe(assetCreateSchema);
}

function updateSchema(asset: AssetDetail, category: Category | undefined, canSeeCost: boolean) {
  return inputShape
    .superRefine((values, context) => {
      if (category === undefined) return;
      for (const name of invalidSpecs(category, values.specs)) context.addIssue({ code: 'custom', path: ['specs', name], message: name });
    })
    .transform((values): z.input<typeof assetUpdateSchema> => {
      const tag = values.asset_tag.trim();
      return {
        asset_id: asset.id,
        row_version: asset.rowVersion ?? 1,
        condition_grade: pick(grades, values.condition_grade, 'A'),
        ...(given(values.purchase_date) === undefined ? {} : { purchase_date: values.purchase_date.trim() }),
        ...(given(values.warranty_end) === undefined ? {} : { warranty_end: values.warranty_end.trim() }),
        ...money(values, canSeeCost),
        ...(tag === (asset.assetTag ?? '') ? {} : { asset_tag: tag === '' ? null : tag }),
        ...(category === undefined ? {} : { specs: specsPayload(category, values.specs), extra_specs: extraSpecsPayload(values.extra_specs) }),
      };
    })
    .pipe(assetUpdateSchema);
}

function defaultsOf(asset: AssetDetail | undefined, costPaise: number | undefined): FormInput {
  return {
    model_id: asset?.modelId ?? '',
    serial: asset?.serial ?? '',
    condition_grade: asset?.grade ?? 'A',
    initial_state: 'available',
    purchase_date: asset?.purchaseDate ?? '',
    purchase_cost_paise: costPaise === undefined ? '' : paiseToRupees(costPaise),
    warranty_end: asset?.warrantyEnd ?? '',
    asset_tag: asset?.assetTag ?? '',
    specs: asset === undefined ? {} : specStrings(asset.specs),
    extra_specs: asset === undefined ? [] : asset.extraSpecs.map((extra) => ({ ...extra })),
  };
}

const fieldIds = {
  model: 'asset-model',
  serial: 'asset-serial',
  tag: 'asset-tag',
  grade: 'asset-grade',
  state: 'asset-state',
  purchaseDate: 'asset-purchase-date',
  cost: 'asset-cost',
  warrantyEnd: 'asset-warranty-end',
} as const;

function modelLabel(model: ModelListItem, categoryName: string): string {
  return `${model.make} ${model.name} (${categoryName})`;
}

const duplicateOf = /by (\S+)$/;

export interface AssetFormProps {
  readonly asset: AssetDetail | undefined;
  readonly costPaise: number | undefined;
  readonly category: Category | undefined;
  readonly onDone: (assetId: string) => void;
}

// CAT-S03: one column. Create takes the model, serial, grade and starting state; edit shows model and serial as read-only text (CAT-012).
// The serial hint reads the local replica and only warns: the server stays the authority (CAT-046).
export function AssetForm({ asset, costPaise, category, onDone }: AssetFormProps) {
  const t = useT();
  const editing = asset !== undefined;
  const canSeeCost = useCan('asset.cost.read');
  const save = useAction(editing ? 'asset.update' : 'asset.create');
  const gate = useCommandGate(save.handle, editing ? 'asset.update' : 'asset.create');
  const canManageModels = useCan('model.manage');
  const models = useQuery(modelListQuery(), selectModelList);
  const schema = useMemo(() => (asset === undefined ? createSchema(canSeeCost) : updateSchema(asset, category, canSeeCost)), [asset, category, canSeeCost]);
  const form = useContractForm(schema, defaultsOf(asset, costPaise));
  const [summary, setSummary] = useState<readonly SummaryItem[]>([]);
  const [target, setTarget] = useState<string | undefined>(undefined);
  const summaryRef = useRef<HTMLDivElement>(null);
  useFocusErrorSummary(summary, summaryRef);
  const serial = form.watch('serial');
  const clash = useQuery(serialClashQuery(editing ? '' : serial));
  const clashId = typeof clash.data[0]?.['business_id'] === 'string' ? clash.data[0]['business_id'] : undefined;
  const errors = form.formState.errors;
  const leaving = target !== undefined;
  const dirty = form.formState.isDirty;

  const blocker = useBlocker({
    shouldBlockFn: () => dirty && !leaving,
    enableBeforeUnload: dirty && !leaving,
    withResolver: true,
  });

  useEffect(() => {
    if (target !== undefined && save.handle.state?.status === 'synced') onDone(target);
  }, [target, save.handle.state?.status, onDone]);

  const submit = form.handleSubmit(
    async (payload) => {
      setSummary([]);
      if (!gate.allowed) return;
      const outcome = await save.run(payload);
      if (outcome.kind !== 'committed') return;
      const created = outcome.result?.['asset_id'];
      setTarget(asset?.id ?? (typeof created === 'string' ? created : undefined));
    },
    (invalid) => {
      const items: SummaryItem[] = [];
      const push = (id: string, label: string, type: string | undefined): void => {
        items.push({ id, label, messageKey: id === fieldIds.cost ? formatKey : fieldErrorKey(type) });
      };
      if (invalid.model_id) push(fieldIds.model, t('cat.form.model'), invalid.model_id.type);
      if (invalid.serial) push(fieldIds.serial, t('cat.form.serial'), invalid.serial.type);
      if (invalid.condition_grade) push(fieldIds.grade, t('cat.form.grade'), invalid.condition_grade.type);
      if (invalid.initial_state) push(fieldIds.state, t('cat.form.initialState'), invalid.initial_state.type);
      if (invalid.purchase_date) push(fieldIds.purchaseDate, t('cat.form.purchaseDate'), invalid.purchase_date.type);
      if (invalid.purchase_cost_paise) push(fieldIds.cost, t('cat.form.cost'), invalid.purchase_cost_paise.type);
      if (invalid.warranty_end) push(fieldIds.warrantyEnd, t('cat.form.warrantyEnd'), invalid.warranty_end.type);
      if (invalid.asset_tag) push(fieldIds.tag, t('cat.form.assetTag'), invalid.asset_tag.type);
      for (const name of Object.keys(invalid.specs ?? {})) items.push({ id: `asset-spec-${name}`, label: t(`cat.spec.${name}`), messageKey: invalidKey });
      setSummary(items);
    },
  );

  const failure = save.failure;
  const failureText =
    failure === undefined
      ? undefined
      : failure.problem?.code === 'SERIAL_DUPLICATE'
        ? t('cat.error.serialDuplicate', { assetId: duplicateOf.exec(failure.problem.detail)?.[1] ?? '', serial: form.getValues('serial').trim() })
        : t(failure.copyKey);
  const saving = save.saving || leaving;
  const invalidSpecNames = Object.keys(errors.specs ?? {});
  const modelError = errors.model_id;
  const serialError = errors.serial;
  const tagError = errors.asset_tag;
  const purchaseError = errors.purchase_date;
  const costError = errors.purchase_cost_paise;
  const warrantyError = errors.warranty_end;

  return (
    <form
      className="flex max-w-[40rem] flex-col gap-4"
      noValidate
      onSubmit={(event) => {
        void submit(event);
      }}
    >
      <ErrorSummary items={summary} summaryRef={summaryRef} />
      {editing ? (
        <div className="flex flex-col gap-2">
          <p className="text-body">
            {asset.make} {asset.modelName}
          </p>
          <p data-latin-only className="font-mono text-mono-sm">
            {asset.serial}
          </p>
          <p className="text-caption text-muted-foreground">{t('cat.form.immutable')}</p>
        </div>
      ) : (
        <>
          <FieldBlock>
            <Label htmlFor={fieldIds.model} requirement="required">
              {t('cat.form.model')}
            </Label>
            {models.loading || models.data.length > 0 ? (
              <Controller
                control={form.control}
                name="model_id"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id={fieldIds.model} {...(modelError === undefined ? {} : { 'aria-invalid': true, 'aria-describedby': errorIdOf(fieldIds.model) })}>
                      <SelectValue placeholder={t('cat.form.noModel')} />
                    </SelectTrigger>
                    <SelectContent>
                      {models.data.map((model) => (
                        <SelectItem key={model.id} value={model.id}>
                          {modelLabel(model, t(`cat.category.${model.category}`))}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            ) : (
              <p className="text-body text-muted-foreground">{t('cat.form.noModels')}</p>
            )}
            {canManageModels ? (
              <Link to="/assets/models/new" className="text-link underline">
                {t('cat.form.addModel')}
              </Link>
            ) : null}
            <FieldError fieldId={fieldIds.model} messageKey={modelError === undefined ? undefined : fieldErrorKey(modelError.type)} />
          </FieldBlock>
          <FieldBlock>
            <Label htmlFor={fieldIds.serial} requirement="required">
              {t('cat.form.serial')}
            </Label>
            <Input
              id={fieldIds.serial}
              data-latin-only
              className="font-mono"
              autoComplete="off"
              invalid={serialError !== undefined}
              describedBy={`${fieldIds.serial}-help${serialError === undefined ? '' : ` ${errorIdOf(fieldIds.serial)}`}`}
              {...form.register('serial')}
            />
            <p id={`${fieldIds.serial}-help`} className="text-caption text-muted-foreground">
              {t('cat.form.serialHelp')}
            </p>
            <p role="status" aria-live="polite" data-serial-hint="" className="text-caption text-warning-subtle-foreground">
              {clashId === undefined ? '' : t('cat.form.serialHint', { assetId: clashId })}
            </p>
            <FieldError fieldId={fieldIds.serial} messageKey={serialError === undefined ? undefined : fieldErrorKey(serialError.type)} />
          </FieldBlock>
        </>
      )}
      <FieldBlock>
        <Label htmlFor={fieldIds.tag} requirement="optional">
          {t('cat.form.assetTag')}
        </Label>
        <Input id={fieldIds.tag} autoComplete="off" invalid={tagError !== undefined} {...(tagError === undefined ? {} : { describedBy: errorIdOf(fieldIds.tag) })} {...form.register('asset_tag')} />
        <FieldError fieldId={fieldIds.tag} messageKey={tagError === undefined ? undefined : fieldErrorKey(tagError.type)} />
      </FieldBlock>
      <fieldset id={fieldIds.grade} tabIndex={-1} className="flex flex-col gap-2 outline-none">
        <legend className="mb-2 text-label">{t('cat.form.grade')}</legend>
        <Controller
          control={form.control}
          name="condition_grade"
          render={({ field }) => (
            <RadioGroup value={field.value} onValueChange={field.onChange}>
              {grades.map((grade) => (
                <div key={grade} className="flex items-center gap-2">
                  <RadioGroupItem id={`asset-grade-${grade}`} value={grade} aria-label={t(`common.state.grade.${grade}`)} />
                  <Label htmlFor={`asset-grade-${grade}`}>
                    <StateBadge group={gradeGroup} value={grade} size="sm" />
                  </Label>
                </div>
              ))}
            </RadioGroup>
          )}
        />
      </fieldset>
      {editing ? null : (
        <fieldset id={fieldIds.state} tabIndex={-1} className="flex flex-col gap-2 outline-none">
          <legend className="mb-2 text-label">{t('cat.form.initialState')}</legend>
          <Controller
            control={form.control}
            name="initial_state"
            render={({ field }) => (
              <RadioGroup value={field.value} onValueChange={field.onChange}>
                {startingStates.map((state) => (
                  <div key={state} className="flex items-center gap-2">
                    <RadioGroupItem id={`asset-state-${state}`} value={state} />
                    <Label htmlFor={`asset-state-${state}`}>{t(`common.state.asset.${state}`)}</Label>
                  </div>
                ))}
              </RadioGroup>
            )}
          />
          <p className="text-caption text-muted-foreground">{t('cat.form.stateHelp')}</p>
        </fieldset>
      )}
      <FieldBlock>
        <Label htmlFor={fieldIds.purchaseDate} requirement="optional">
          {t('cat.form.purchaseDate')}
        </Label>
        <Input id={fieldIds.purchaseDate} type="date" invalid={purchaseError !== undefined} {...(purchaseError === undefined ? {} : { describedBy: errorIdOf(fieldIds.purchaseDate) })} {...form.register('purchase_date')} />
        <FieldError fieldId={fieldIds.purchaseDate} messageKey={purchaseError === undefined ? undefined : fieldErrorKey(purchaseError.type)} />
      </FieldBlock>
      {canSeeCost ? (
        <FieldBlock>
          <Label htmlFor={fieldIds.cost} requirement="optional">
            {t('cat.form.cost')}
          </Label>
          <Input
            id={fieldIds.cost}
            inputMode="decimal"
            autoComplete="off"
            invalid={costError !== undefined}
            describedBy={`${fieldIds.cost}-help${costError === undefined ? '' : ` ${errorIdOf(fieldIds.cost)}`}`}
            {...form.register('purchase_cost_paise')}
          />
          <p id={`${fieldIds.cost}-help`} className="text-caption text-muted-foreground">
            {t('cat.form.costHelp')}
          </p>
          <FieldError fieldId={fieldIds.cost} messageKey={costError === undefined ? undefined : formatKey} />
        </FieldBlock>
      ) : null}
      <FieldBlock>
        <Label htmlFor={fieldIds.warrantyEnd} requirement="optional">
          {t('cat.form.warrantyEnd')}
        </Label>
        <Input id={fieldIds.warrantyEnd} type="date" invalid={warrantyError !== undefined} {...(warrantyError === undefined ? {} : { describedBy: errorIdOf(fieldIds.warrantyEnd) })} {...form.register('warranty_end')} />
        <FieldError fieldId={fieldIds.warrantyEnd} messageKey={warrantyError === undefined ? undefined : fieldErrorKey(warrantyError.type)} />
      </FieldBlock>
      {editing && category !== undefined ? (
        <fieldset className="flex flex-col gap-4">
          <legend className="mb-2 text-title-section">{t('cat.form.specs')}</legend>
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
                  />
                )}
              />
            )}
          />
        </fieldset>
      ) : null}
      {failureText === undefined ? null : (
        <p role="alert" className="text-caption text-danger-subtle-foreground">
          {failureText}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <GatedPrimary type="submit" reasonKey={gate.reasonKey} pendingLabel={saving ? t('cmd.status.pending.saving') : undefined}>
          {t('cat.form.save')}
        </GatedPrimary>
        <Button variant="outline" asChild>
          {asset === undefined ? <Link to="/assets">{t('common.action.cancel')}</Link> : <Link to="/assets/$assetId" params={{ assetId: asset.id }}>{t('common.action.cancel')}</Link>}
        </Button>
      </div>
      <ConfirmDangerous
        open={blocker.status === 'blocked'}
        onOpenChange={(open) => {
          if (!open) blocker.reset?.();
        }}
        onConfirm={() => {
          blocker.proceed?.();
        }}
      >
        <ConfirmDangerous.Title>{t('cat.form.leaveTitle')}</ConfirmDangerous.Title>
        <ConfirmDangerous.Consequence>{t('cat.form.leaveBody')}</ConfirmDangerous.Consequence>
        <ConfirmDangerous.Cancel>{t('cat.form.leaveCancel')}</ConfirmDangerous.Cancel>
        <ConfirmDangerous.Confirm>{t('cat.form.leaveConfirm')}</ConfirmDangerous.Confirm>
      </ConfirmDangerous>
    </form>
  );
}
