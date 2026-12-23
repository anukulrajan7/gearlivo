import type { RentalLine } from '@gearlivo/sdk';
import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Input, Label, RadioGroup, RadioGroupItem, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, useT } from '@gearlivo/ui-web';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { z } from 'zod';
import type { Failure } from '../errors.ts';
import { FieldBlock, FieldError, errorIdOf } from '../form-field.tsx';
import { paiseToRupees, rupeesToPaise } from '../money.ts';

const findingKinds = ['discrepancy', 'finding'] as const;
const methods = ['upi', 'neft', 'cash', 'cheque'] as const;
type Method = (typeof methods)[number];

export interface LineBalance {
  readonly lineId: string;
  readonly unit: string;
  readonly remainingPaise: number;
  readonly expectedPaise: number | null;
}

interface ShellProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly title: string;
  readonly description: string;
  readonly pending: boolean;
  readonly failure: Failure | undefined;
  readonly submitLabel: string;
  readonly onSubmit: () => void;
  readonly gateReasonKey: string | undefined;
  /** The form cannot be sent yet; the fields say why, so no extra line is shown. */
  readonly blocked?: boolean;
  readonly onCloseAutoFocus?: (event: Event) => void;
  readonly children: ReactNode;
}

export function DialogShell({ open, onOpenChange, title, description, pending, failure, submitLabel, onSubmit, gateReasonKey, blocked = false, onCloseAutoFocus, children }: ShellProps) {
  const t = useT();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-screen overflow-y-auto" {...(onCloseAutoFocus === undefined ? {} : { onCloseAutoFocus })}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit();
          }}
        >
          {children}
          {failure === undefined ? null : (
            <p role="alert" className="text-caption text-danger-subtle-foreground">
              {t(failure.copyKey)}
            </p>
          )}
          {gateReasonKey === undefined ? null : <p className="text-caption text-muted-foreground">{t(gateReasonKey)}</p>}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => { onOpenChange(false); }}>
              {t('common.action.cancel')}
            </Button>
            <Button type="submit" disabled={pending} aria-disabled={gateReasonKey === undefined && !blocked ? undefined : true}>
              {submitLabel}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function MethodField({ id, value, onChange }: { readonly id: string; readonly value: Method; readonly onChange: (next: Method) => void }) {
  const t = useT();
  return (
    <FieldBlock>
      <Label htmlFor={id}>{t('gp.deposit.method')}</Label>
      <Select value={value} onValueChange={(next) => { const found = methods.find((method) => method === next); if (found !== undefined) onChange(found); }}>
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {methods.map((method) => (
            <SelectItem key={method} value={method}>
              {t(`gp.deposit.method.${method}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FieldBlock>
  );
}

export function TextField({ id, label, value, onChange, errorKey, inputMode, ...rest }: { readonly id: string; readonly label: string; readonly value: string; readonly onChange: (next: string) => void; readonly errorKey: string | undefined; readonly inputMode?: 'decimal'; readonly type?: 'date'; readonly max?: string; readonly maxLength?: number }) {
  return (
    <FieldBlock>
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} value={value} {...rest} {...(inputMode === undefined ? {} : { inputMode })} invalid={errorKey !== undefined} {...(errorKey === undefined ? {} : { describedBy: errorIdOf(id) })} onChange={(event) => { onChange(event.target.value); }} />
      <FieldError fieldId={id} messageKey={errorKey} />
    </FieldBlock>
  );
}

interface CommonProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly pending: boolean;
  readonly failure: Failure | undefined;
  readonly gateReasonKey: string | undefined;
  readonly lines: readonly LineBalance[];
}

export interface RecordPayload {
  readonly method: Method;
  readonly reference?: string;
  readonly allocations: { rental_line_id: string; amount_paise: number }[];
}

// GP-029, GP-S11: one amount per unit, prefilled with the expected deposit, in rupees typed as text and turned into whole paise (DS-030).
export function RecordDepositDialog({ lines, onSubmit, ...shell }: CommonProps & { readonly onSubmit: (payload: RecordPayload) => void }) {
  const t = useT();
  const [method, setMethod] = useState<Method>('upi');
  const [reference, setReference] = useState('');
  const [amounts, setAmounts] = useState<Readonly<Record<string, string>>>(() => Object.fromEntries(lines.map((line) => [line.lineId, line.expectedPaise === null ? '' : paiseToRupees(line.expectedPaise)])));
  const [errors, setErrors] = useState<Readonly<Record<string, string>>>({});

  function submit(): void {
    const found: Record<string, string> = {};
    const allocations: { rental_line_id: string; amount_paise: number }[] = [];
    for (const line of lines) {
      const paise = rupeesToPaise(amounts[line.lineId] ?? '');
      if (paise === undefined) continue;
      if (!Number.isSafeInteger(paise) || paise < 1) found[line.lineId] = 'gp.deposit.amountInvalid';
      else allocations.push({ rental_line_id: line.lineId, amount_paise: paise });
    }
    if (Object.keys(found).length === 0 && allocations.length === 0) found['all'] = 'gp.deposit.allocationsNeeded';
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    onSubmit({ method, ...(reference.trim() === '' ? {} : { reference: reference.trim() }), allocations });
  }

  return (
    <DialogShell {...shell} title={t('gp.deposit.record')} description={t('gp.deposit.title')} submitLabel={t('gp.deposit.record')} onSubmit={submit}>
      <MethodField id="deposit-record-method" value={method} onChange={setMethod} />
      <TextField id="deposit-record-reference" label={t('gp.deposit.reference')} value={reference} onChange={setReference} errorKey={undefined} />
      {lines.map((line) => (
        <TextField
          key={line.lineId}
          id={`deposit-record-${line.lineId}`}
          label={t('gp.deposit.amountFor', { unit: line.unit })}
          value={amounts[line.lineId] ?? ''}
          inputMode="decimal"
          onChange={(next) => { setAmounts((current) => ({ ...current, [line.lineId]: next })); }}
          errorKey={errors[line.lineId]}
        />
      ))}
      {errors['all'] === undefined ? null : <p role="alert" className="text-caption text-danger-subtle-foreground">{t(errors['all'])}</p>}
    </DialogShell>
  );
}

function LineField({ id, lines, value, onChange }: { readonly id: string; readonly lines: readonly LineBalance[]; readonly value: string | undefined; readonly onChange: (next: string) => void }) {
  const t = useT();
  return (
    <FieldBlock>
      <Label htmlFor={id}>{t('gp.deposit.line')}</Label>
      <Select value={value ?? ''} onValueChange={onChange}>
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {lines.map((line) => (
            <SelectItem key={line.lineId} value={line.lineId}>
              {line.unit}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FieldBlock>
  );
}

export interface ReleasePayload {
  readonly rental_line_id: string;
  readonly amount_paise?: number;
  readonly method: Method;
  readonly reference?: string;
}

// GP-030: without an amount the whole remaining balance of the line is released.
export function ReleaseDepositDialog({ lines, onSubmit, ...shell }: CommonProps & { readonly onSubmit: (payload: ReleasePayload) => void }) {
  const t = useT();
  const releasable = lines.filter((line) => line.remainingPaise > 0);
  const [lineId, setLineId] = useState<string | undefined>(releasable[0]?.lineId);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<Method>('upi');
  const [reference, setReference] = useState('');
  const [errorKey, setErrorKey] = useState<string | undefined>(undefined);

  function submit(): void {
    const paise = rupeesToPaise(amount);
    if (lineId === undefined || (paise !== undefined && (!Number.isSafeInteger(paise) || paise < 1))) {
      setErrorKey('gp.deposit.amountInvalid');
      return;
    }
    setErrorKey(undefined);
    onSubmit({ rental_line_id: lineId, ...(paise === undefined ? {} : { amount_paise: paise }), method, ...(reference.trim() === '' ? {} : { reference: reference.trim() }) });
  }

  return (
    <DialogShell {...shell} title={t('gp.deposit.release')} description={t('gp.deposit.releaseHint')} submitLabel={t('gp.deposit.release')} onSubmit={submit}>
      {releasable.length === 0 ? <p className="text-body">{t('gp.deposit.noReleasable')}</p> : <LineField id="deposit-release-line" lines={releasable} value={lineId} onChange={setLineId} />}
      <TextField id="deposit-release-amount" label={t('gp.deposit.amount')} value={amount} inputMode="decimal" onChange={setAmount} errorKey={errorKey} />
      <MethodField id="deposit-release-method" value={method} onChange={setMethod} />
      <TextField id="deposit-release-reference" label={t('gp.deposit.reference')} value={reference} onChange={setReference} errorKey={undefined} />
    </DialogShell>
  );
}

export interface ProposePayload {
  readonly rental_line_id: string;
  readonly amount_paise: number;
  readonly reason: string;
  readonly discrepancy_id?: string;
  readonly finding_id?: string;
}

const idSchema = z.uuid();

// GP-031: a deduction names the discrepancy or inspection finding it is for. Until a screen lists them (the return screens), the ID is pasted. The same uuid rule as the contract decides, so the error shows on the field and never as a form-level failure.
export function ProposeDeductionDialog({ lines, onSubmit, ...shell }: CommonProps & { readonly onSubmit: (payload: ProposePayload) => void }) {
  const t = useT();
  const releasable = lines.filter((line) => line.remainingPaise > 0);
  const [lineId, setLineId] = useState<string | undefined>(releasable[0]?.lineId);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [kind, setKind] = useState<'discrepancy' | 'finding'>('discrepancy');
  const [linkedId, setLinkedId] = useState('');
  const [errors, setErrors] = useState<Readonly<Record<string, string>>>({});

  function submit(): void {
    const found: Record<string, string> = {};
    const paise = rupeesToPaise(amount);
    if (paise === undefined || !Number.isSafeInteger(paise) || paise < 1) found['amount'] = 'gp.deposit.amountInvalid';
    if (reason.trim().length < 3) found['reason'] = 'gp.deposit.reasonShort';
    if (!idSchema.safeParse(linkedId.trim()).success) found['id'] = 'gp.deposit.idInvalid';
    setErrors(found);
    if (Object.keys(found).length > 0 || lineId === undefined || paise === undefined) return;
    onSubmit({ rental_line_id: lineId, amount_paise: paise, reason: reason.trim(), ...(kind === 'discrepancy' ? { discrepancy_id: linkedId.trim() } : { finding_id: linkedId.trim() }) });
  }

  return (
    <DialogShell {...shell} title={t('gp.deposit.propose')} description={t('gp.deposit.proposedDone')} submitLabel={t('gp.deposit.propose')} onSubmit={submit}>
      {releasable.length === 0 ? <p className="text-body">{t('gp.deposit.noReleasable')}</p> : <LineField id="deposit-propose-line" lines={releasable} value={lineId} onChange={setLineId} />}
      <TextField id="deposit-propose-amount" label={t('gp.deposit.amount')} value={amount} inputMode="decimal" onChange={setAmount} errorKey={errors['amount']} />
      <TextField id="deposit-propose-reason" label={t('gp.deposit.reason')} value={reason} onChange={setReason} errorKey={errors['reason']} />
      <fieldset className="flex flex-col gap-2">
        <legend className="text-label">{t('gp.deposit.findingKind')}</legend>
        <RadioGroup value={kind} onValueChange={(next) => { setKind(next === 'finding' ? 'finding' : 'discrepancy'); }}>
          {findingKinds.map((value) => (
            <div key={value} className="flex items-center gap-2">
              <RadioGroupItem id={`deposit-propose-kind-${value}`} value={value} />
              <Label htmlFor={`deposit-propose-kind-${value}`}>{t(`gp.deposit.findingKind.${value}`)}</Label>
            </div>
          ))}
        </RadioGroup>
      </fieldset>
      <TextField id="deposit-propose-id" label={t('gp.deposit.findingId')} value={linkedId} onChange={setLinkedId} errorKey={errors['id']} />
    </DialogShell>
  );
}

export function lineBalanceOf(line: RentalLine, remainingPaise: number): LineBalance {
  return { lineId: line.id, unit: line.businessId ?? line.serial ?? line.assetId, remainingPaise, expectedPaise: line.expectedDepositPaise };
}
