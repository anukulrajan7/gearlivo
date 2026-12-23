import type { PaymentRecord } from '@gearlivo/contracts';
import { useSdk } from '@gearlivo/sdk/react';
import { Button, Checkbox, Label, RadioGroup, RadioGroupItem, useT, useUi } from '@gearlivo/ui-web';
import { useState } from 'react';
import type { Failure } from '../errors.ts';
import { rupeesToPaise } from '../money.ts';
import { isoDayIn, useOrgDateText } from '../org-date.ts';
import { DialogShell, TextField } from './deposit-dialogs.tsx';
import { useMoneyText } from './money-text.ts';

const methods = ['upi', 'neft', 'cash', 'cheque'] as const;
type Method = (typeof methods)[number];

const noteLimit = 200;
const amountChoices = { full: 'full', other: 'other' } as const;

// The server's rule (RF-031): spaces and case do not matter, only cash may go without a reference.
function referenceError(method: Method, reference: string): string | undefined {
  const text = reference.replace(/\s/g, '').toUpperCase();
  if (text === '') return method === 'cash' ? undefined : 'rf.payment.refRequired';
  return text.length > 35 || !/^[A-Z0-9/-]+$/.test(text) ? 'rf.payment.refInvalid' : undefined;
}

interface EarlierEntry {
  readonly posted_on: string;
  readonly amount_paise?: number;
  readonly customer_name?: string;
}

function earlierOf(failure: Failure | undefined): EarlierEntry | undefined {
  if (failure?.problem?.code !== 'DUPLICATE_PAYMENT_REFERENCE') return undefined;
  return failure.problem.extensions?.['earlier'] as EarlierEntry | undefined;
}

function excessOf(failure: Failure | undefined): number | undefined {
  if (failure?.problem?.code !== 'OVERPAYMENT_NEEDS_CONFIRMATION') return undefined;
  const excess = failure.problem.extensions?.['excess_paise'];
  return typeof excess === 'number' ? excess : undefined;
}

/** A rental's payment names the rental. From the statement it names the customer (RF-030). */
type PaymentTarget = { readonly rentalId: string; readonly customerId?: never } | { readonly customerId: string; readonly rentalId?: never };

type PaymentDialogProps = PaymentTarget & {
  readonly heading: string;
  readonly duePaise: number;
  readonly netPaise: number;
  readonly pending: boolean;
  readonly failure: Failure | undefined;
  readonly gateReasonKey: string | undefined;
  readonly onOpenChange: (open: boolean) => void;
  readonly onSubmit: (payload: PaymentRecord) => void;
  /** Where the focus goes when the dialog closes. It has no trigger of its own, so the focus would drop to the page. */
  readonly returnFocus: () => HTMLElement | null;
};

// RF-S05, RF-052, RF-062.
export function PaymentDialog({ rentalId, customerId, heading, duePaise, netPaise, pending, failure, gateReasonKey, onOpenChange, onSubmit, returnFocus }: PaymentDialogProps) {
  const t = useT();
  const money = useMoneyText();
  const dateText = useOrgDateText();
  const { orgTimeZone } = useUi();
  const { now } = useSdk();
  const [today] = useState(() => isoDayIn(now(), orgTimeZone));
  // Taken when the form opens: a retry of this form must send the same amount even if the balance is read again in between.
  const [atOpen] = useState(() => ({ due: duePaise, net: netPaise }));
  const [choice, setChoice] = useState<'full' | 'other'>(atOpen.due > 0 ? 'full' : 'other');
  const [other, setOther] = useState('');
  const [method, setMethod] = useState<Method>('upi');
  const [reference, setReference] = useState('');
  const [receivedOn, setReceivedOn] = useState(today);
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  // An answer to a prompt holds only for the amount, method and reference it was about.
  const [duplicateFor, setDuplicateFor] = useState<string | undefined>(undefined);
  const [overFor, setOverFor] = useState<string | undefined>(undefined);
  const [sentFor, setSentFor] = useState<string | undefined>(undefined);

  const amount = choice === 'full' ? atOpen.due : rupeesToPaise(other);
  const validAmount = amount !== undefined && Number.isSafeInteger(amount) && amount > 0 ? amount : undefined;
  const key = `${String(validAmount)}|${method}|${reference.trim()}`;
  const amountKey = validAmount === undefined ? 'rf.payment.amountInvalid' : undefined;
  const refKey = referenceError(method, reference);
  const dateKey = receivedOn === '' || receivedOn > today ? 'rf.payment.dateInvalid' : undefined;
  const invalid = amountKey !== undefined || refKey !== undefined || dateKey !== undefined;
  const locked = failure?.problem?.code === 'IDEMPOTENCY_KEY_REUSED';
  const current = sentFor === key ? failure : undefined;
  const earlier = earlierOf(current);
  const excess = excessOf(current);
  const shownFailure = earlier === undefined && excess === undefined ? failure : undefined;

  function send(acceptOverpayment: boolean): void {
    setTried(true);
    if (invalid || locked || gateReasonKey !== undefined || validAmount === undefined) return;
    setSentFor(key);
    if (acceptOverpayment) setOverFor(key);
    onSubmit({
      ...(rentalId === undefined ? { customer_id: customerId } : { rental_id: rentalId }),
      amount_paise: validAmount,
      method,
      received_on: receivedOn,
      ...(reference.trim() === '' ? {} : { reference: reference.trim() }),
      ...(note.trim() === '' ? {} : { note: note.trim() }),
      ...(duplicateFor === key ? { acknowledge_duplicate: true } : {}),
      ...(acceptOverpayment || overFor === key ? { acknowledge_overpayment: true } : {}),
    });
  }

  const after = validAmount === undefined ? undefined : atOpen.net - validAmount;
  const submitLabel = pending ? t('rf.payment.recording') : validAmount === undefined ? t('rf.payment.title') : t('rf.payment.submit', { amount: money(validAmount) });

  return (
    <DialogShell
      open
      onOpenChange={onOpenChange}
      title={t('rf.payment.title')}
      description={heading}
      pending={pending}
      failure={shownFailure}
      submitLabel={submitLabel}
      gateReasonKey={gateReasonKey}
      blocked={invalid || locked}
      onSubmit={() => { send(false); }}
      onCloseAutoFocus={(event) => {
        const target = returnFocus();
        if (!target?.isConnected) return;
        event.preventDefault();
        target.focus();
      }}
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="text-label">{t('rf.payment.amount')}</legend>
        <RadioGroup value={choice} onValueChange={(next) => { setChoice(next === 'full' ? 'full' : 'other'); }} className="flex flex-wrap gap-4">
          {atOpen.due > 0 ? (
            <div className="flex items-center gap-2">
              <RadioGroupItem id="payment-full" value={amountChoices.full} />
              <Label htmlFor="payment-full">{t('rf.payment.fullDue', { amount: money(atOpen.due) })}</Label>
            </div>
          ) : null}
          <div className="flex items-center gap-2">
            <RadioGroupItem id="payment-other" value={amountChoices.other} />
            <Label htmlFor="payment-other">{t('rf.payment.otherAmount')}</Label>
          </div>
        </RadioGroup>
      </fieldset>
      {choice === 'other' ? <TextField id="payment-amount" label={t('rf.payment.amountField')} value={other} inputMode="decimal" onChange={setOther} errorKey={tried ? amountKey : undefined} /> : null}
      <fieldset className="flex flex-col gap-2">
        <legend className="text-label">{t('rf.payment.methodLabel')}</legend>
        <RadioGroup value={method} onValueChange={(next) => { setMethod(methods.find((entry) => entry === next) ?? 'upi'); }} className="flex flex-wrap gap-4">
          {methods.map((entry) => (
            <div key={entry} className="flex items-center gap-2">
              <RadioGroupItem id={`payment-method-${entry}`} value={entry} />
              <Label htmlFor={`payment-method-${entry}`}>{t('rf.payment.method', { method: entry })}</Label>
            </div>
          ))}
        </RadioGroup>
      </fieldset>
      <TextField id="payment-reference" label={t('rf.payment.ref', { method })} value={reference} onChange={setReference} errorKey={tried ? refKey : undefined} />
      {method === 'cash' ? null : <p className="text-caption text-muted-foreground">{t('rf.payment.refHint', { method })}</p>}
      <TextField id="payment-received" type="date" max={today} label={t('rf.payment.receivedOn')} value={receivedOn} onChange={setReceivedOn} errorKey={tried ? dateKey : undefined} />
      <TextField id="payment-note" maxLength={noteLimit} label={t('rf.payment.note')} value={note} onChange={setNote} errorKey={undefined} />
      <p className="text-caption text-muted-foreground">{t('rf.money.noteCount', { count: note.length })}</p>
      <div role="status" className="flex flex-col gap-2">
        {after === undefined ? null : <p className="text-body">{t(after < 0 ? 'rf.payment.afterCredit' : 'rf.payment.after', { amount: money(Math.abs(after)) })}</p>}
        {earlier === undefined ? null : (
          <>
            <p className="text-body text-danger-subtle-foreground">
              {earlier.customer_name === undefined
                ? t('rf.payment.dupNoCustomer', { date: dateText(earlier.posted_on) })
                : t('rf.payment.dup', { date: dateText(earlier.posted_on), customer: earlier.customer_name })}
              {earlier.amount_paise === undefined ? null : ` ${t('rf.payment.dupAmount', { amount: money(earlier.amount_paise) })}`}
            </p>
            <div className="flex items-center gap-2">
              <Checkbox id="payment-duplicate" checked={duplicateFor === key} onCheckedChange={(checked) => { setDuplicateFor(checked === true ? key : undefined); }} />
              <Label htmlFor="payment-duplicate">{t('rf.payment.dupConfirm')}</Label>
            </div>
          </>
        )}
        {excess === undefined ? null : (
          <>
            <p className="text-body text-danger-subtle-foreground">{t('rf.payment.over', { excess: money(excess) })}</p>
            <Button type="button" variant="outline" disabled={pending} onClick={() => { send(true); }}>
              {t('rf.payment.recordAnyway')}
            </Button>
          </>
        )}
      </div>
    </DialogShell>
  );
}
