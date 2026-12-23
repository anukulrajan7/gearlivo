import { chargeAmountReasons, proposableChargeKinds } from '@gearlivo/contracts';
import type { ChargeDetail, ChargePropose } from '@gearlivo/contracts';
import type { RentalDetail } from '@gearlivo/sdk';
import { useLatePreview, useServicePreview, useTargetActions } from '@gearlivo/sdk/react';
import { Label, MoneyAmount, RadioGroup, RadioGroupItem, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, StateBadge, useT } from '@gearlivo/ui-web';
import { useState } from 'react';
import { z } from 'zod';
import type { Failure } from '../errors.ts';
import { FieldBlock, FieldError, errorIdOf } from '../form-field.tsx';
import { paiseToRupees, rupeesToPaise } from '../money.ts';
import { useOrgDateText } from '../org-date.ts';
import { focusOnClose } from '../return-focus.ts';
import { DialogShell, TextField } from './deposit-dialogs.tsx';
import { badges, unitOf, useMoneyText } from './money-text.ts';

type Kind = (typeof proposableChargeKinds)[number];
type AmountReason = (typeof chargeAmountReasons)[number];

const noLine = 'none';
const linkKinds = ['discrepancy', 'finding'] as const;
const idSchema = z.uuid();
const noteLimit = 200;

function Picker({ id, label, value, onChange, options, errorKey }: { readonly id: string; readonly label: string; readonly value: string; readonly onChange: (next: string) => void; readonly options: readonly { readonly value: string; readonly label: string }[]; readonly errorKey?: string | undefined }) {
  return (
    <FieldBlock>
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} {...(errorKey === undefined ? {} : { 'aria-invalid': true, 'aria-describedby': errorIdOf(id) })}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <FieldError fieldId={id} messageKey={errorKey} />
    </FieldBlock>
  );
}

interface ChargeDialogProps {
  readonly rental: RentalDetail;
  readonly heading: string;
  readonly charges: readonly ChargeDetail[];
  readonly pending: boolean;
  readonly failure: Failure | undefined;
  readonly gateReasonKey: string | undefined;
  readonly onOpenChange: (open: boolean) => void;
  readonly onSubmit: (payload: ChargePropose) => void;
  readonly returnFocus: () => HTMLElement | null;
}

// RF-S07, RF-021..025. The server derives the estimate and decides about approval again; what this form shows is a preview.
export function ChargeDialog({ rental, heading, charges, pending, failure, gateReasonKey, onOpenChange, onSubmit, returnFocus }: ChargeDialogProps) {
  const t = useT();
  const money = useMoneyText();
  const dateText = useOrgDateText();
  const actions = useTargetActions({ rentalId: rental.id });
  const [chargesAtOpen] = useState(charges);
  const [kind, setKind] = useState<Kind>('late_fee');
  const [lineId, setLineId] = useState(rental.lines.length === 1 ? (rental.lines[0]?.id ?? noLine) : noLine);
  const [typed, setTyped] = useState<string | undefined>(undefined);
  const [reason, setReason] = useState<AmountReason | ''>('');
  const [linkKind, setLinkKind] = useState<(typeof linkKinds)[number]>('discrepancy');
  const [linkedId, setLinkedId] = useState('');
  const [actionId, setActionId] = useState(noLine);
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);

  const late = kind === 'late_fee';
  const needsLink = kind === 'damage' || kind === 'missing_accessory';
  const line = lineId === noLine ? undefined : lineId;
  const preview = useLatePreview(late ? line : undefined);
  const estimate = preview.result?.kind === 'ok' ? preview.result.data : undefined;
  const amountText = typed ?? (estimate !== undefined && estimate.amount_paise > 0 ? paiseToRupees(estimate.amount_paise) : '');
  const amount = rupeesToPaise(amountText);
  const validAmount = amount !== undefined && Number.isSafeInteger(amount) && amount > 0 ? amount : undefined;
  const approval = useServicePreview(validAmount);
  const evaluation = approval.result?.kind === 'ok' ? approval.result.data.approval : undefined;
  const hasLateFeeAtOpen = late && chargesAtOpen.some((charge) => charge.kind === 'late_fee' && charge.rental_line_id === line && (charge.state === 'proposed' || charge.state === 'posted'));
  const earlierId = failure?.problem?.extensions?.['charge_id'];
  // Someone else may have added a late fee after this form's figures were read. The refusal then names it (RF-025).
  // It is remembered, so a later failure with another cause does not drop the reason again.
  const [sentLateFor, setSentLateFor] = useState<string | undefined>(undefined);
  const [refusedLines, setRefusedLines] = useState<readonly string[]>([]);
  if (sentLateFor !== undefined && typeof earlierId === 'string' && !refusedLines.includes(sentLateFor)) setRefusedLines([...refusedLines, sentLateFor]);
  const hasLateFee = hasLateFeeAtOpen || (late && line !== undefined && refusedLines.includes(line));
  const reasonNeeded = late && line !== undefined && !preview.loading && (estimate === undefined || hasLateFee || (validAmount !== undefined && validAmount !== estimate.amount_paise));

  const lineKey = late && line === undefined ? 'rf.charge.lineRequired' : undefined;
  const amountKey = validAmount === undefined ? 'rf.payment.amountInvalid' : undefined;
  const reasonKey = reasonNeeded && reason === '' ? 'rf.charge.reasonRequired' : undefined;
  const linkKey = needsLink && !idSchema.safeParse(linkedId.trim()).success ? 'rf.charge.linkInvalid' : undefined;
  const locked = failure?.problem?.code === 'IDEMPOTENCY_KEY_REUSED';
  const invalid = lineKey !== undefined || amountKey !== undefined || reasonKey !== undefined || linkKey !== undefined || (late && preview.loading);
  const earlier = typeof earlierId === 'string' ? charges.find((charge) => charge.charge_id === earlierId) : undefined;
  const billedNow = evaluation?.required === false;

  function submit(): void {
    setTried(true);
    if (invalid || locked || gateReasonKey !== undefined || validAmount === undefined) return;
    setSentLateFor(late ? line : undefined);
    onSubmit({
      rental_id: rental.id,
      kind,
      amount_paise: validAmount,
      ...(line === undefined ? {} : { rental_line_id: line }),
      ...(reasonNeeded && reason !== '' ? { amount_reason: reason } : {}),
      ...(needsLink ? (linkKind === 'discrepancy' ? { discrepancy_id: linkedId.trim() } : { finding_id: linkedId.trim() }) : {}),
      ...(kind === 'service' && actionId !== noLine ? { action_id: actionId } : {}),
      ...(note.trim() === '' ? {} : { note: note.trim() }),
    });
  }

  return (
    <DialogShell
      open
      onOpenChange={onOpenChange}
      title={t('rf.charge.title')}
      description={heading}
      pending={pending}
      failure={failure}
      submitLabel={pending ? t('rf.charge.saving') : t(billedNow ? 'rf.charge.billSubmit' : 'rf.charge.proposeSubmit')}
      gateReasonKey={gateReasonKey}
      blocked={invalid || locked}
      onSubmit={submit}
      onCloseAutoFocus={focusOnClose(returnFocus)}
    >
      {earlier === undefined ? null : (
        <p className="text-body">{t('rf.charge.earlier', { kind: earlier.kind, amount: money(earlier.amount_paise), date: dateText(earlier.effective_from) })}</p>
      )}
      <Picker
        id="charge-kind"
        label={t('rf.charge.kindLabel')}
        value={kind}
        onChange={(next) => {
          setKind(proposableChargeKinds.find((entry) => entry === next) ?? 'late_fee');
          setTyped(undefined);
          setReason('');
        }}
        options={proposableChargeKinds.map((entry) => ({ value: entry, label: t('rf.charge.kind', { kind: entry }) }))}
      />
      <Picker
        id="charge-line"
        label={t('rf.charge.line')}
        value={lineId}
        onChange={(next) => {
          setLineId(next);
          setTyped(undefined);
          setReason('');
        }}
        options={[{ value: noLine, label: t(late ? 'rf.charge.pickLine' : 'rf.charge.wholeRental') }, ...rental.lines.map((entry) => ({ value: entry.id, label: unitOf(entry) }))]}
        errorKey={tried ? lineKey : undefined}
      />
      {late && line !== undefined ? (
        <div role="status" className="flex flex-col gap-2">
          {preview.loading ? <p className="text-body">{t('common.loading.label')}</p> : null}
          {estimate === undefined ? (
            preview.loading ? null : <p className="text-body">{t('rf.charge.estimateUnavailable')}</p>
          ) : (
            <>
              <p className="flex flex-wrap items-center gap-2">
                <StateBadge {...badges.estimated} />
                <MoneyAmount paise={estimate.amount_paise} />
              </p>
              <p className="text-caption text-muted-foreground">{t('rf.charge.rate', { periods: estimate.late_periods, rate: money(estimate.rate_paise), basis: estimate.rate_basis, percent: estimate.late_fee_bp / 100 })}</p>
            </>
          )}
          {hasLateFee ? <p className="text-body">{t('rf.charge.secondLateFee')}</p> : null}
        </div>
      ) : null}
      {needsLink ? (
        <>
          <fieldset className="flex flex-col gap-2">
            <legend className="text-label">{t('rf.charge.linkKind')}</legend>
            <RadioGroup value={linkKind} onValueChange={(next) => { setLinkKind(next === 'finding' ? 'finding' : 'discrepancy'); }}>
              {linkKinds.map((entry) => (
                <div key={entry} className="flex items-center gap-2">
                  <RadioGroupItem id={`charge-link-${entry}`} value={entry} />
                  <Label htmlFor={`charge-link-${entry}`}>{t(`rf.charge.linkKind.${entry}`)}</Label>
                </div>
              ))}
            </RadioGroup>
          </fieldset>
          <TextField id="charge-link-id" label={t('rf.charge.linkId')} value={linkedId} onChange={setLinkedId} errorKey={tried ? linkKey : undefined} />
        </>
      ) : null}
      {kind === 'service' && actions.data.length > 0 ? (
        <Picker
          id="charge-action"
          label={t('rf.charge.action')}
          value={actionId}
          onChange={setActionId}
          options={[{ value: noLine, label: t('rf.charge.noAction') }, ...actions.data.map((entry) => ({ value: entry.id, label: t(`common.state.actionType.${entry.type}`) }))]}
        />
      ) : null}
      <TextField id="charge-amount" label={t('rf.payment.amountField')} value={amountText} inputMode="decimal" onChange={setTyped} errorKey={tried ? amountKey : undefined} />
      {reasonNeeded ? (
        <Picker
          id="charge-reason"
          label={t('rf.charge.reason')}
          value={reason}
          onChange={(next) => { setReason(chargeAmountReasons.find((entry) => entry === next) ?? ''); }}
          options={chargeAmountReasons.map((entry) => ({ value: entry, label: t(`rf.charge.reason.${entry}`) }))}
          errorKey={tried ? reasonKey : undefined}
        />
      ) : null}
      <p role="status" className="text-body">
        {evaluation === undefined
          ? null
          : !evaluation.required
            ? t('rf.charge.billNow')
            : evaluation.policy_version === null
              ? t('rf.charge.needsApprovalDefault')
              : t('rf.charge.needsApproval', { n: evaluation.policy_version })}
      </p>
      <TextField id="charge-note" maxLength={noteLimit} label={t('rf.payment.note')} value={note} onChange={setNote} errorKey={undefined} />
      <p className="text-caption text-muted-foreground">{t('rf.money.noteCount', { count: note.length })}</p>
    </DialogShell>
  );
}
