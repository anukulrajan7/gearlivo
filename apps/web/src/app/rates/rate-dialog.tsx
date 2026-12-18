import { maxRatePaise, rateBases } from '@gearlivo/contracts';
import { useSlice2Commands } from '@gearlivo/sdk/react';
import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Input, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, useT } from '@gearlivo/ui-web';
import { useState } from 'react';
import { FieldBlock, FieldError, errorIdOf } from '../form-field.tsx';
import { paiseToRupees, rupeesToPaise } from '../money.ts';
import { useOnlineGate } from '../use-command-gate.ts';
import { useRentalAction } from '../use-rental-action.ts';

export type RateBasis = (typeof rateBases)[number];

export interface RateRow {
  readonly policyId: string;
  readonly modelId: string;
  readonly modelName: string;
  readonly basis: RateBasis;
  readonly ratePaise: number;
  readonly depositPaise: number | null;
}

export interface ModelOption {
  readonly id: string;
  readonly name: string;
}

interface RateDialogProps {
  readonly mode: 'create' | 'supersede';
  readonly row: RateRow | undefined;
  readonly models: readonly ModelOption[];
  readonly today: string;
  readonly tomorrow: string;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}

const ids = { model: 'rate-model', amount: 'rate-amount', deposit: 'rate-deposit', from: 'rate-from' } as const;
const isoDate = /^\d{4}-\d{2}-\d{2}$/;

// RF-S02, RF-002, RF-004: Add rate sends pricePolicy.create; Change rate sends pricePolicy.supersede for the open window of that model and basis. Online-only (RF-054).
export function RateDialog({ mode, row, models, today, tomorrow, onClose, onSaved }: RateDialogProps) {
  const t = useT();
  const cmds = useSlice2Commands();
  const create = useRentalAction(cmds.pricePolicy.create);
  const supersede = useRentalAction(cmds.pricePolicy.supersede);
  const action = mode === 'create' ? create : supersede;
  const gate = useOnlineGate(true);
  const [modelId, setModelId] = useState<string | undefined>(row?.modelId);
  const [basis, setBasis] = useState<RateBasis>(row?.basis ?? 'daily');
  const [rate, setRate] = useState(row === undefined ? '' : paiseToRupees(row.ratePaise));
  const [deposit, setDeposit] = useState(row?.depositPaise == null ? '' : paiseToRupees(row.depositPaise));
  const [from, setFrom] = useState(mode === 'create' ? today : tomorrow);
  const [errors, setErrors] = useState<Readonly<Record<string, string>>>({});

  async function submit(): Promise<void> {
    const found: Record<string, string> = {};
    const ratePaise = rupeesToPaise(rate);
    const depositPaise = rupeesToPaise(deposit);
    if (ratePaise === undefined || !Number.isSafeInteger(ratePaise) || ratePaise < 1 || ratePaise > maxRatePaise) found['rate'] = 'rf.policy.rateInvalid';
    if (depositPaise !== undefined && (!Number.isSafeInteger(depositPaise) || depositPaise > maxRatePaise)) found['deposit'] = 'rf.policy.depositInvalid';
    if (!isoDate.test(from)) found['from'] = 'rf.policy.dateInvalid';
    if (mode === 'create' && modelId === undefined) found['model'] = 'rf.policy.modelInvalid';
    setErrors(found);
    if (Object.keys(found).length > 0 || ratePaise === undefined || !gate.allowed) return;
    const extras = depositPaise === undefined ? {} : { expected_deposit_paise: depositPaise };
    const outcome =
      mode === 'create' && modelId !== undefined
        ? await create.run({ model_id: modelId, rate_basis: basis, rate_paise: ratePaise, effective_from: from, ...extras })
        : row === undefined
          ? undefined
          : await supersede.run({ policy_id: row.policyId, rate_paise: ratePaise, effective_from: from, ...extras });
    if (outcome?.kind === 'committed') onSaved();
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t(mode === 'create' ? 'rf.policy.dialogCreate' : 'rf.policy.dialogChange')}</DialogTitle>
          <DialogDescription>{row === undefined ? t('rf.rates.intro') : t('rf.policy.dialogChangeFor', { model: row.modelName, basis: t(`gp.wizard.rate.${row.basis}`) })}</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          {mode === 'create' ? (
            <>
              <FieldBlock>
                <Label htmlFor="rate-model" requirement="required">
                  {t('rf.policy.model')}
                </Label>
                <Select value={modelId ?? ''} onValueChange={setModelId}>
                  <SelectTrigger id="rate-model" aria-invalid={errors['model'] === undefined ? undefined : true} {...(errors['model'] === undefined ? {} : { 'aria-describedby': errorIdOf(ids.model) })}>
                    <SelectValue placeholder={t('rf.policy.modelPlaceholder')} />
                  </SelectTrigger>
                  <SelectContent>
                    {models.map((model) => (
                      <SelectItem key={model.id} value={model.id}>
                        {model.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError fieldId={ids.model} messageKey={errors['model']} />
              </FieldBlock>
              <FieldBlock>
                <Label htmlFor="rate-basis">{t('rf.policy.basis')}</Label>
                <Select
                  value={basis}
                  onValueChange={(next) => {
                    const found = rateBases.find((value) => value === next);
                    if (found !== undefined) setBasis(found);
                  }}
                >
                  <SelectTrigger id="rate-basis">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {rateBases.map((value) => (
                      <SelectItem key={value} value={value}>
                        {t(`gp.wizard.rate.${value}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {basis === 'monthly' ? <p className="text-caption text-muted-foreground">{t('rf.policy.basisMonthlyNote')}</p> : null}
              </FieldBlock>
            </>
          ) : null}
          <FieldBlock>
            <Label htmlFor="rate-amount" requirement="required">
              {t('rf.policy.rate')}
            </Label>
            <Input
              id="rate-amount"
              inputMode="decimal"
              value={rate}
              invalid={errors['rate'] !== undefined}
              {...(errors['rate'] === undefined ? {} : { describedBy: errorIdOf(ids.amount) })}
              onChange={(event) => {
                setRate(event.target.value);
              }}
            />
            <FieldError fieldId={ids.amount} messageKey={errors['rate']} />
          </FieldBlock>
          <FieldBlock>
            <Label htmlFor="rate-deposit">{t('rf.policy.deposit')}</Label>
            <Input
              id="rate-deposit"
              inputMode="decimal"
              value={deposit}
              invalid={errors['deposit'] !== undefined}
              {...(errors['deposit'] === undefined ? {} : { describedBy: errorIdOf(ids.deposit) })}
              onChange={(event) => {
                setDeposit(event.target.value);
              }}
            />
            <FieldError fieldId={ids.deposit} messageKey={errors['deposit']} />
          </FieldBlock>
          <FieldBlock>
            <Label htmlFor="rate-from" requirement="required">
              {t('rf.policy.from')}
            </Label>
            <Input
              id="rate-from"
              type="date"
              value={from}
              {...(mode === 'create' ? {} : { min: tomorrow })}
              invalid={errors['from'] !== undefined}
              {...(errors['from'] === undefined ? {} : { describedBy: errorIdOf(ids.from) })}
              onChange={(event) => {
                setFrom(event.target.value);
              }}
            />
            <FieldError fieldId={ids.from} messageKey={errors['from']} />
          </FieldBlock>
          {action.failure === undefined ? null : (
            <p role="alert" className="text-caption text-danger-subtle-foreground">
              {t(action.failure.copyKey)}
            </p>
          )}
          {gate.reasonKey === undefined ? null : <p className="text-caption text-muted-foreground">{t(gate.reasonKey)}</p>}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              {t('common.action.cancel')}
            </Button>
            <Button type="submit" disabled={action.pending} aria-disabled={gate.allowed ? undefined : true}>
              {action.pending ? t('rf.policy.saving') : t('rf.policy.save')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
