import { chargeReverseReasons, paymentReverseReasons } from '@gearlivo/contracts';
import { useCustomerBalance } from '@gearlivo/sdk/react';
import { ConfirmDangerous, Input, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, useT } from '@gearlivo/ui-web';
import { useState } from 'react';
import type { Failure } from '../errors.ts';
import { useMoneyText } from './money-text.ts';

const pickId = 'reverse-pick';
const waitingId = 'reverse-waiting';

export interface ReverseTarget {
  readonly type: 'payment' | 'charge';
  readonly id: string;
  readonly amountPaise: number;
  readonly what: string;
  /** The entry's date, as shown in the list. */
  readonly on: string;
}

export interface ReverseInput {
  readonly reason: string;
  readonly note: string | undefined;
}

/** The balance the screen shows, so the consequence is stated in the same terms: one rental's, or the customer's. */
type ReverseBalance = { readonly rentalNetPaise: number; readonly customerNetPaise?: never } | { readonly customerNetPaise: number; readonly rentalNetPaise?: never };

type ReverseDialogProps = ReverseBalance & {
  readonly target: ReverseTarget;
  readonly customerId: string | undefined;
  readonly pending: boolean;
  readonly failure: Failure | undefined;
  readonly offline: boolean;
  /** Set while another entry is still being sent; nothing can be sent until it is answered. */
  readonly waitingKey: string | undefined;
  readonly onOpenChange: (open: boolean) => void;
  readonly onSubmit: (input: ReverseInput) => void;
};

// RF-S06, RF-053: the consequence in words, a typed reason, and only then the reversal. A reversal is owner only, so the customer balance may be read (RF-051).
export function ReverseDialog({ target, customerId, rentalNetPaise, customerNetPaise, pending, failure, offline, waitingKey, onOpenChange, onSubmit }: ReverseDialogProps) {
  const t = useT();
  const money = useMoneyText();
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const balance = useCustomerBalance(target.type === 'payment' ? customerId : undefined);
  const customer = balance.result?.kind === 'ok' ? balance.result.data : undefined;
  const reasons: readonly string[] = target.type === 'payment' ? paymentReverseReasons : chargeReverseReasons;
  const after = (rentalNetPaise ?? customerNetPaise) + (target.type === 'payment' ? target.amountPaise : -target.amountPaise);
  const creditRemoved = customer === undefined ? 0 : Math.min(customer.credit_paise, target.amountPaise);
  const creditUnknown = target.type === 'payment' && !balance.loading && customer === undefined;
  const reading = target.type === 'payment' && balance.loading;
  const locked = failure?.problem?.code === 'IDEMPOTENCY_KEY_REUSED';
  const afterKeys = customerNetPaise === undefined ? { due: 'rf.reverse.rentalDue', credit: 'rf.reverse.rentalCredit' } : { due: 'rf.reverse.customerDue', credit: 'rf.reverse.customerCredit' };
  const blocked = reason === '' || reading || locked || waitingKey !== undefined;
  const describedBy = waitingKey === undefined ? pickId : waitingId;

  return (
    <ConfirmDangerous
      open
      onOpenChange={onOpenChange}
      needsConnection={offline}
      onConfirm={() => {
        if (blocked || pending) return;
        onSubmit({ reason, note: note.trim() === '' ? undefined : note.trim() });
      }}
    >
      <ConfirmDangerous.Title>{t('rf.reverse.title', { type: target.type })}</ConfirmDangerous.Title>
      <ConfirmDangerous.Consequence>
        {t(target.type === 'payment' ? 'rf.reverse.paymentConsequence' : 'rf.reverse.chargeConsequence', { amount: money(target.amountPaise) })}
      </ConfirmDangerous.Consequence>
      <div className="flex w-full flex-col gap-4">
        <p className="text-label">{`${target.what} · ${target.on}`}</p>
        <div role="status" className="flex flex-col gap-2 text-body">
          <p>{t(after < 0 ? afterKeys.credit : afterKeys.due, { amount: money(Math.abs(after)) })}</p>
          {customer === undefined || creditRemoved <= 0 ? null : (
            <p>{t('rf.reverse.creditConsequence', { credit: money(creditRemoved), due: money(Math.max(0, customer.net_paise + target.amountPaise)) })}</p>
          )}
          {creditUnknown ? <p>{t('rf.reverse.creditUnknown')}</p> : null}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="reverse-reason">{t('rf.reverse.reason')}</Label>
          <Select value={reason} onValueChange={setReason}>
            <SelectTrigger id="reverse-reason">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {reasons.map((entry) => (
                <SelectItem key={entry} value={entry}>
                  {t('rf.reverse.reasonName', { reason: entry })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="reverse-note">{t('rf.payment.note')}</Label>
          <Input id="reverse-note" maxLength={200} value={note} onChange={(event) => { setNote(event.target.value); }} />
        </div>
        {failure === undefined ? null : (
          <p role="alert" className="text-caption text-danger-subtle-foreground">
            {t(failure.copyKey)}
          </p>
        )}
        {waitingKey === undefined ? null : <p id={waitingId} role="status" className="text-caption text-muted-foreground">{t(waitingKey)}</p>}
        {reason === '' ? <p id={pickId} className="text-caption text-muted-foreground">{t('rf.reverse.pickReason')}</p> : null}
      </div>
      <ConfirmDangerous.Cancel />
      <ConfirmDangerous.Confirm disabled={pending} {...(blocked ? { 'aria-disabled': true, 'aria-describedby': describedBy } : {})}>
        {pending ? t('rf.reverse.reversing') : t('rf.reverse.action')}
      </ConfirmDangerous.Confirm>
    </ConfirmDangerous>
  );
}
