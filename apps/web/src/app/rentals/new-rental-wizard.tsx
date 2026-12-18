import { formatPaise } from '@gearlivo/i18n';
import { conflictsOf, modelListQuery, priceChangeOf, selectModelList } from '@gearlivo/sdk';
import type { ReservationConflictItem } from '@gearlivo/sdk';
import { useCustomerOptions, useEligibleUnits, usePricingPreview, useQuery, useRatesAccess, useRecipientOptions, useSdk, useSlice2Abilities, useSlice2Commands } from '@gearlivo/sdk/react';
import {
  Button,
  Checkbox,
  ConfirmDangerous,
  DateRangePicker,
  EmptyState,
  Input,
  Label,
  LoadingSkeleton,
  MoneyAmount,
  ReservationConflictPanel,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  useT,
  useUi,
} from '@gearlivo/ui-web';
import type { PickedRange, ReservationConflict } from '@gearlivo/ui-web';
import { Link, useBlocker, useNavigate } from '@tanstack/react-router';
import { useMemo, useRef, useState } from 'react';
import { copyKeyForCode } from '../errors.ts';
import { FieldBlock, FieldError, errorIdOf } from '../form-field.tsx';
import { GatedPrimary } from '../gated-primary.tsx';
import { useOnlineGate } from '../use-command-gate.ts';
import { useRentalAction } from '../use-rental-action.ts';
import { isoDayIn } from '../org-date.ts';
import { rentalLabel } from './labels.ts';

const ids = { customer: 'wizard-customer', recipient: 'wizard-recipient', model: 'wizard-model', count: 'wizard-count' } as const;
const steps = ['customer', 'laptops', 'dates', 'units', 'review'] as const;
type Step = (typeof steps)[number];
const maxLaptops = 100;
const bases = ['daily', 'weekly'] as const;

function isBasis(value: string): value is (typeof bases)[number] {
  return value === 'daily' || value === 'weekly';
}

type Errors = Readonly<Record<string, { readonly key: string; readonly values?: Record<string, number> }>>;

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function StepList({ current }: { readonly current: Step }) {
  const t = useT();
  return (
    <ol aria-label={t('gp.wizard.stepsLabel')} className="flex flex-wrap gap-4 text-caption">
      {steps.map((step, index) => (
        <li key={step} {...(step === current ? { 'aria-current': 'step' as const } : {})} className={step === current ? 'text-label' : 'text-muted-foreground'}>
          {t('gp.wizard.step', { n: index + 1, total: steps.length, name: t(`gp.wizard.stepName.${step}`) })}
        </li>
      ))}
    </ol>
  );
}

// GP-S02, GP-S03, GP-S04, GP-069: five steps (customer, laptops, dates, units, review). Nothing is held until Reserve (GP-003). Reserve sends rental.createDraft and then rental.reserve with the shown preview hash (GP-056).
export function NewRentalWizard() {
  const t = useT();
  const { locale, orgTimeZone } = useUi();
  const sdk = useSdk();
  const navigate = useNavigate();
  const abilities = useSlice2Abilities();
  const canManageRates = useRatesAccess().allowed;
  const gate = useOnlineGate(abilities.createRental && abilities.reserve);
  const cmds = useSlice2Commands();
  const createDraft = useRentalAction(cmds.rental.createDraft);
  const reserve = useRentalAction(cmds.rental.reserve);
  const customers = useCustomerOptions();
  const models = useQuery(modelListQuery(), selectModelList);

  const [step, setStep] = useState<Step>('customer');
  const [customerId, setCustomerId] = useState<string | undefined>(undefined);
  const [recipientId, setRecipientId] = useState<string | undefined>(undefined);
  const [modelId, setModelId] = useState<string | undefined>(undefined);
  const [countText, setCountText] = useState('1');
  const [basis, setBasis] = useState<(typeof bases)[number]>('daily');
  const [range, setRange] = useState<PickedRange>({});
  const [picked, setPicked] = useState<readonly string[]>([]);
  const [errors, setErrors] = useState<Errors>({});
  const [conflicts, setConflicts] = useState<readonly ReservationConflictItem[]>([]);
  const [known, setKnown] = useState<Readonly<Record<string, string>>>({});
  const [priceChanged, setPriceChanged] = useState<{ readonly oldPaise: number; readonly newPaise: number } | undefined>(undefined);
  const draft = useRef<{ readonly key: string; readonly rentalId: string; readonly hash: string; readonly totalPaise: number } | undefined>(undefined);
  const orphans = useRef<string[]>([]);
  const done = useRef(false);

  const recipients = useRecipientOptions(customerId);
  const count = Number(countText);
  const hasRange = range.start !== undefined && range.start !== '' && range.end !== undefined && range.end !== '';
  const dates = hasRange ? { startOn: range.start ?? '', endOn: range.end ?? '' } : undefined;
  const eligible = useEligibleUnits(modelId, dates);
  const model = models.data.find((entry) => entry.id === modelId);
  const modelLabel = model === undefined ? '' : `${model.make} ${model.name}`;
  const customerName = customers.data.find((entry) => entry.id === customerId)?.name ?? '';
  const recipientName = recipients.data.find((entry) => entry.id === recipientId)?.name ?? '';
  const unitName = (assetId: string): string => eligible.units.find((unit) => unit.id === assetId)?.businessId ?? known[assetId] ?? assetId;

  const previewInput = useMemo(
    () => (step === 'review' && dates !== undefined && modelId !== undefined && picked.length > 0 ? { start_on: dates.startOn, end_on: dates.endOn, rate_basis: basis, lines: picked.map(() => ({ model_id: modelId })) } : undefined),
    [step, dates?.startOn, dates?.endOn, modelId, basis, picked],
  );
  const preview = usePricingPreview(previewInput);
  const priced = preview.result?.kind === 'ok' && preview.result.data.kind === 'priced' ? preview.result.data.snapshot : undefined;
  const refused = preview.result?.kind === 'ok' && preview.result.data.kind === 'refused' ? preview.result.data : undefined;

  const hasInput = customerId !== undefined;
  const blocker = useBlocker({ shouldBlockFn: () => hasInput && !done.current, enableBeforeUnload: () => hasInput && !done.current, withResolver: true });

  function validate(target: Step): Errors {
    const next: Record<string, { key: string; values?: Record<string, number> }> = {};
    if (target === 'customer') {
      if (customerId === undefined) next['customer'] = { key: 'gp.wizard.error.customer' };
      if (recipientId === undefined) next['recipient'] = { key: 'gp.wizard.error.recipient' };
    }
    if (target === 'laptops') {
      if (modelId === undefined) next['model'] = { key: 'gp.wizard.error.model' };
      if (!Number.isInteger(count) || count < 1 || count > maxLaptops) next['count'] = { key: 'gp.wizard.error.count' };
    }
    if (target === 'dates') {
      if (!hasRange || (range.end ?? '') < (range.start ?? '')) next['dates'] = { key: hasRange ? 'gp.wizard.endBeforeStart' : 'gp.wizard.error.dates' };
      else if (eligible.blocked.some((blocked) => blocked.start <= (range.end ?? '') && (range.start ?? '') <= blocked.end)) next['dates'] = { key: 'gp.wizard.error.datesBlocked' };
    }
    if (target === 'units' && picked.length !== count) next['units'] = { key: 'gp.wizard.error.unitsShort', values: { count } };
    return next;
  }

  function goto(target: Step): void {
    setErrors({});
    setStep(target);
  }

  function next(): void {
    const found = validate(step);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    const index = steps.indexOf(step);
    if (step === 'dates') setPicked(eligible.units.filter((unit) => unit.ineligible === undefined).slice(0, count).map((unit) => unit.id));
    setConflicts([]);
    setPriceChanged(undefined);
    setStep(steps[index + 1] ?? 'review');
  }

  function back(): void {
    setErrors({});
    setStep(steps[Math.max(0, steps.indexOf(step) - 1)] ?? 'customer');
  }

  function toggle(assetId: string, on: boolean): void {
    setPicked((current) => (on ? [...current, assetId] : current.filter((id) => id !== assetId)));
  }

  function useAlternative(conflictLineId: string, alternativeAssetId: string): void {
    const conflict = conflicts.find((entry) => entry.lineId === conflictLineId);
    if (conflict === undefined) return;
    const alternative = conflict.alternatives.find((entry) => entry.assetId === alternativeAssetId);
    if (alternative === undefined) return;
    setKnown((current) => ({ ...current, [conflict.assetId]: conflict.businessId, [alternative.assetId]: alternative.businessId }));
    setPicked((current) => current.map((id) => (id === conflict.assetId ? alternative.assetId : id)));
    setConflicts((current) => current.filter((entry) => entry.lineId !== conflictLineId));
    draft.current = undefined;
  }

  async function submitReserve(): Promise<void> {
    if (!gate.allowed || priced === undefined || customerId === undefined || recipientId === undefined || dates === undefined) return;
    setConflicts([]);
    setPriceChanged(undefined);
    const payload = { customer_id: customerId, rate_basis: basis, start_on: dates.startOn, end_on: dates.endOn, lines: picked.map((assetId) => ({ asset_id: assetId, recipient_id: recipientId })) };
    const key = JSON.stringify(payload);
    let target = draft.current?.key === key ? draft.current : undefined;
    if (target === undefined) {
      const created = await createDraft.run(payload);
      if (created.kind !== 'committed') return;
      const draftPreview = created.result?.['preview'] as { preview_hash?: unknown; total_paise?: unknown } | undefined;
      target = { key, rentalId: asString(created.result?.['rental_id']), hash: asString(draftPreview?.preview_hash), totalPaise: typeof draftPreview?.total_paise === 'number' ? draftPreview.total_paise : priced.total_paise };
      draft.current = target;
    }
    if (target.hash !== priced.preview_hash) {
      draft.current = undefined;
      orphans.current.push(target.rentalId);
      setPriceChanged({ oldPaise: priced.total_paise, newPaise: target.totalPaise });
      preview.refresh();
      return;
    }
    const outcome = await reserve.run({ rental_id: target.rentalId, preview_hash: priced.preview_hash });
    if (outcome.kind === 'committed') {
      done.current = true;
      for (const rentalId of orphans.current) void cmds.rental.cancel({ rental_id: rentalId }).catch(() => undefined);
      orphans.current = [];
      void navigate({ to: '/rentals/$rentalId', params: { rentalId: target.rentalId } });
      return;
    }
    if (outcome.kind !== 'rejected') return;
    draft.current = undefined;
    orphans.current.push(target.rentalId);
    if (outcome.problem.code === 'RESERVATION_CONFLICT') setConflicts(conflictsOf(outcome.problem));
    if (outcome.problem.code === 'PRICE_CHANGED') {
      const change = priceChangeOf(outcome.problem);
      setPriceChanged({ oldPaise: priced.total_paise, newPaise: change?.totalPaise ?? priced.total_paise + (change?.deltaPaise ?? 0) });
      preview.refresh();
    }
  }

  const conflictItems: readonly ReservationConflict[] = conflicts.map((conflict) => ({
    id: conflict.lineId,
    unit: conflict.businessId,
    model: modelLabel,
    rental: rentalLabel(conflict.conflictingRentalId),
    from: conflict.conflictingStartOn,
    to: conflict.conflictingEndOn,
    alternatives: conflict.alternatives.map((alternative) => ({ id: alternative.assetId, unit: alternative.businessId })),
  }));

  const failure = createDraft.failure ?? reserve.failure;
  const rejectedProblem = failure?.kind === 'rejected' ? failure.problem?.code : undefined;
  const showFailure = failure !== undefined && rejectedProblem !== 'RESERVATION_CONFLICT' && rejectedProblem !== 'PRICE_CHANGED';
  const busy = createDraft.pending || reserve.pending;
  const reserveReason = !gate.allowed ? gate.reasonKey : conflicts.length > 0 ? 'gp.wizard.conflictPending' : priced === undefined ? (preview.loading ? 'gp.wizard.price.updating' : 'gp.wizard.reserveDisabledNoPrice') : undefined;

  const selectField = (id: string, label: string, value: string | undefined, placeholder: string, options: readonly { id: string; name: string }[], onChange: (next: string) => void, errorKey: string | undefined) => (
    <FieldBlock>
      <Label htmlFor={id} requirement="required">
        {label}
      </Label>
      <Select value={value ?? ''} onValueChange={onChange}>
        <SelectTrigger id={id} aria-invalid={errorKey === undefined ? undefined : true} {...(errorKey === undefined ? {} : { 'aria-describedby': errorIdOf(id) })}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.id} value={option.id}>
              {option.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <FieldError fieldId={id} messageKey={errorKey} />
    </FieldBlock>
  );

  const customerField = selectField(ids.customer, t('gp.wizard.customer'), customerId, t('gp.wizard.customerPlaceholder'), customers.data, (next) => { setCustomerId(next); setRecipientId(undefined); }, errors['customer']?.key);
  const recipientField = selectField(ids.recipient, t('gp.wizard.recipient'), recipientId, t('gp.wizard.recipientPlaceholder'), recipients.data, setRecipientId, errors['recipient']?.key);
  const modelField = selectField(ids.model, t('gp.wizard.model'), modelId, t('gp.wizard.modelPlaceholder'), models.data.filter((entry) => !entry.archived).map((entry) => ({ id: entry.id, name: `${entry.make} ${entry.name}` })), (next) => { setModelId(next); setPicked([]); }, errors['model']?.key);
  const reviewRows = [
    ['customer', t('gp.wizard.customer'), `${customerName} · ${recipientName}`],
    ['laptops', t('gp.wizard.model'), `${String(picked.length)} × ${modelLabel}`],
    ['dates', t('gp.wizard.stepName.dates'), t('gp.wizard.review.dates', { start: range.start ?? '', end: range.end ?? '', basis: t(`gp.wizard.rate.${basis}`) })],
  ] as const;
  const unitsEligible = eligible.units.filter((unit) => unit.ineligible === undefined);
  const unitsBlocked = eligible.units.filter((unit) => unit.ineligible !== undefined);

  return (
    <div className="flex flex-col gap-4" data-new-rental="">
      <StepList current={step} />
      {step === 'customer' ? (
        customers.loading ? (
          <LoadingSkeleton shape="line" count={2} />
        ) : customers.data.length === 0 ? (
          <EmptyState>
            <EmptyState.Body>{t('gp.wizard.noCustomers')}</EmptyState.Body>
          </EmptyState>
        ) : (
          <div className="flex max-w-read flex-col gap-4">
            {customerField}
            {customerId === undefined
              ? null
              : recipients.data.length === 0 && !recipients.loading
                ? <p className="text-body text-muted-foreground">{t('gp.wizard.noRecipients')}</p>
                : recipientField}
          </div>
        )
      ) : null}
      {step === 'laptops' ? (
        <div className="flex max-w-read flex-col gap-4">
          {modelField}
          <FieldBlock>
            <Label htmlFor="wizard-count" requirement="required">
              {t('gp.wizard.count')}
            </Label>
            <Input id="wizard-count" type="number" min={1} max={maxLaptops} inputMode="numeric" value={countText} invalid={errors['count'] !== undefined} {...(errors['count'] === undefined ? {} : { describedBy: errorIdOf(ids.count) })} onChange={(event) => { setCountText(event.target.value); setPicked([]); }} />
            <FieldError fieldId={ids.count} messageKey={errors['count']?.key} />
          </FieldBlock>
          <FieldBlock>
            <Label htmlFor="wizard-basis">{t('gp.wizard.rateBasis')}</Label>
            <Select value={basis} onValueChange={(next) => { if (isBasis(next)) setBasis(next); }}>
              <SelectTrigger id="wizard-basis">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {bases.map((value) => (
                  <SelectItem key={value} value={value}>
                    {t(`gp.wizard.rate.${value}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FieldBlock>
        </div>
      ) : null}
      {step === 'dates' ? (
        <div className="flex flex-col gap-2">
          <h2 className="text-title-card">{t('gp.wizard.dates.title')}</h2>
          <DateRangePicker value={range} onChange={(value) => { setRange(value); setPicked([]); }} blocked={eligible.blocked} initialMonth={isoDayIn(sdk.now(), orgTimeZone).slice(0, 7)} state={eligible.loading ? 'loading' : 'ready'} />
          {errors['dates'] === undefined ? null : (
            <p id={errorIdOf('wizard-dates')} role="alert" className="text-caption text-danger-subtle-foreground">
              {t(errors['dates'].key)}
            </p>
          )}
        </div>
      ) : null}
      {step === 'units' ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="text-title-card">{t('gp.wizard.units.title')}</legend>
          <p role="status" aria-live="polite" className="text-body">
            {t('gp.wizard.units.selected', { selected: picked.length, count })}
          </p>
          {unitsEligible.length === 0 ? <p className="text-body text-muted-foreground">{t('gp.wizard.units.none')}</p> : null}
          <ul className="flex flex-col gap-2">
            {unitsEligible.map((unit) => (
              <li key={unit.id} className="flex items-center gap-2">
                <Checkbox id={`unit-${unit.id}`} checked={picked.includes(unit.id)} onCheckedChange={(checked) => { toggle(unit.id, checked === true); }} />
                <Label htmlFor={`unit-${unit.id}`}>
                  <span data-latin-only className="font-mono text-mono-sm">
                    {unit.businessId}
                  </span>
                  {unit.grade === null ? '' : ` · ${t('gp.wizard.units.grade', { grade: unit.grade })}`}
                </Label>
              </li>
            ))}
          </ul>
          {unitsBlocked.length === 0 ? null : (
            <>
              <h3 className="text-label">{t('gp.wizard.units.unavailableTitle')}</h3>
              <ul className="flex flex-col gap-2">
                {unitsBlocked.map((unit) => (
                  <li key={unit.id} className="flex items-center gap-2 text-muted-foreground">
                    <Checkbox id={`unit-${unit.id}`} checked={false} disabled />
                    <Label htmlFor={`unit-${unit.id}`}>
                      <span data-latin-only className="font-mono text-mono-sm">
                        {unit.businessId}
                      </span>
                      {' · '}
                      {unit.ineligible?.kind === 'reserved'
                        ? t('gp.wizard.units.reserved', { rental: rentalLabel(unit.ineligible.rentalId), from: unit.ineligible.startOn, to: unit.ineligible.endOn })
                        : t('gp.wizard.units.state', { state: t(`common.state.asset.${unit.ineligible?.state ?? ''}`) })}
                    </Label>
                  </li>
                ))}
              </ul>
            </>
          )}
          {errors['units'] === undefined ? null : (
            <p role="alert" className="text-caption text-danger-subtle-foreground">
              {t(errors['units'].key, errors['units'].values)}
            </p>
          )}
        </fieldset>
      ) : null}
      {step === 'review' ? (
        <div className="flex flex-col gap-4">
          <h2 className="text-title-card">{t('gp.wizard.review.title')}</h2>
          <dl className="grid max-w-read gap-2">
            {reviewRows.map(([target, label, value]) => (
              <div key={target} className="flex flex-wrap items-center gap-2">
                <dt className="text-caption text-muted-foreground">{label}</dt>
                <dd className="text-body">{value}</dd>
                <Button variant="ghost" size="sm" aria-label={`${t('gp.wizard.review.change')}: ${label}`} onClick={() => { goto(target); }}>
                  {t('gp.wizard.review.change')}
                </Button>
              </div>
            ))}
            <div className="flex flex-wrap items-center gap-2">
              <dt className="text-caption text-muted-foreground">{t('gp.wizard.stepName.units')}</dt>
              <dd className="text-body" data-latin-only>
                {picked.map(unitName).join(', ')}
              </dd>
              <Button variant="ghost" size="sm" aria-label={`${t('gp.wizard.review.change')}: ${t('gp.wizard.stepName.units')}`} onClick={() => { goto('units'); }}>
                {t('gp.wizard.review.change')}
              </Button>
            </div>
          </dl>
          <section aria-label={t('gp.wizard.price.title')} aria-busy={preview.loading} className="flex max-w-read flex-col gap-2 rounded-md border border-border bg-card p-4">
            <h3 className="text-title-card">{t('gp.wizard.price.title')}</h3>
            {preview.loading ? <p role="status" className="text-body">{t('gp.wizard.price.updating')}</p> : null}
            {priced === undefined ? null : (
              <>
                <ul className="flex flex-col gap-2">
                  {priced.lines.map((line) => (
                    <li key={line.line_index} className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-body">{t('gp.wizard.price.line', { unit: unitName(picked[line.line_index] ?? ''), periods: t('rf.preview.periods', { count: line.billable_periods }) })}</span>
                      <MoneyAmount paise={line.subtotal_paise} />
                    </li>
                  ))}
                </ul>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-label">{t('rf.preview.total')}</span>
                  <MoneyAmount paise={priced.total_paise} variant="emphasis" />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-body">{t('rf.preview.deposit')}</span>
                  <MoneyAmount paise={priced.expected_deposit_total_paise} />
                </div>
              </>
            )}
            {refused === undefined ? null : (
              <p role="alert" className="text-body text-danger-subtle-foreground">
                {t(refused.code === 'NO_PRICE_POLICY' ? 'rf.error.noPolicy' : copyKeyForCode(refused.code), { count: picked.length })}{' '}
                {refused.code === 'NO_PRICE_POLICY' && canManageRates ? (
                  <Link to="/settings/rates" className="text-link underline">
                    {t('rf.rates.title')}
                  </Link>
                ) : null}
              </p>
            )}
            {preview.result !== undefined && preview.result.kind !== 'ok' ? (
              <p role="alert" className="text-body">
                {t(preview.result.kind === 'offline' ? 'cmd.disabled.needsConnection' : preview.result.kind === 'forbidden' ? 'gp.wizard.price.forbidden' : 'gp.wizard.price.unavailable')}{' '}
                {preview.result.kind === 'unavailable' ? (
                  <Button variant="outline" size="sm" onClick={preview.refresh}>
                    {t('gp.wizard.price.retry')}
                  </Button>
                ) : null}
              </p>
            ) : null}
          </section>
          {conflicts.length === 0 ? null : (
            <>
              <p className="text-body">{t('gp.reserve.noUnitReserved')}</p>
              <ReservationConflictPanel
                conflicts={conflictItems}
                pending={busy}
                onUseAlternative={useAlternative}
                onChangeDates={() => { goto('dates'); }}
                onChangeModel={() => { goto('laptops'); }}
              />
            </>
          )}
          {priceChanged === undefined ? null : (
            <div role="alert" className="flex flex-col gap-2 text-body text-danger-subtle-foreground" data-price-changed="">
              <p>{t('rf.error.priceChanged')}</p>
              <p>{t('rf.preview.changed', { old: formatPaise(BigInt(priceChanged.oldPaise), locale), new: formatPaise(BigInt(priceChanged.newPaise), locale), delta: formatPaise(BigInt(priceChanged.newPaise - priceChanged.oldPaise), locale) })}</p>
            </div>
          )}
          {showFailure ? (
            <p role="alert" className="text-caption text-danger-subtle-foreground">
              {t(failure.copyKey)}
            </p>
          ) : null}
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" onClick={() => { void navigate({ to: '/rentals' }); }}>
          {t('common.action.cancel')}
        </Button>
        {step === 'customer' ? null : (
          <Button variant="outline" onClick={back} disabled={busy}>
            {t('common.action.back')}
          </Button>
        )}
        {step === 'review' ? (
          <GatedPrimary
            reasonKey={reserveReason}
            pendingLabel={busy ? t('gp.wizard.reserving') : undefined}
            onClick={() => {
              void submitReserve();
            }}
          >
            {priced === undefined ? t('gp.wizard.price.updating') : t('gp.wizard.reserve', { total: formatPaise(BigInt(priced.total_paise), locale) })}
          </GatedPrimary>
        ) : (
          <Button onClick={next}>{t('common.action.next')}</Button>
        )}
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
        <ConfirmDangerous.Title>{t('gp.wizard.leaveTitle')}</ConfirmDangerous.Title>
        <ConfirmDangerous.Consequence>{t('gp.wizard.leaveBody')}</ConfirmDangerous.Consequence>
        <ConfirmDangerous.Cancel>{t('gp.wizard.stay')}</ConfirmDangerous.Cancel>
        <ConfirmDangerous.Confirm>{t('gp.wizard.leave')}</ConfirmDangerous.Confirm>
      </ConfirmDangerous>
    </div>
  );
}
