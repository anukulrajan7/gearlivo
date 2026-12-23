import { maxInvoiceCharges } from '@gearlivo/contracts';
import type { InvoiceCreateDraft, RentalMoney } from '@gearlivo/contracts';
import type { RentalDetail } from '@gearlivo/sdk';
import { useCustomerStatement } from '@gearlivo/sdk/react';
import { Button, Checkbox, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DisabledReason, ErrorState, Label, LoadingSkeleton, MoneyAmount, StateBadge, useT } from '@gearlivo/ui-web';
import { useNavigate } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { useOrgDateText } from '../org-date.ts';
import { rentalLabel } from '../rentals/labels.ts';
import { badges, unitById } from '../rentals/money-text.ts';
import type { MoneyAction } from '../use-money-action.ts';
import { DraftMarker } from './draft-marker.tsx';
import { invoiceFailureKey } from './invoice-failure.ts';

// The statement read takes a date range; a draft may bill any posted charge, so the range covers the whole ledger.
const wholeLedger = { from: '2000-01-01', to: '9999-12-31' };

interface Choice {
  readonly id: string;
  readonly name: string;
  readonly on: string;
  readonly amountPaise: number;
}

interface Excluded {
  readonly id: string;
  readonly name: string;
  readonly amountPaise: number;
  readonly awaitingApproval: boolean;
}

type Source =
  | { readonly kind: 'loading' }
  | { readonly kind: 'offline' }
  | { readonly kind: 'failed'; readonly retry: () => void }
  | { readonly kind: 'ready'; readonly choices: readonly Choice[]; readonly excluded: readonly Excluded[] };

interface DialogProps {
  readonly customerId: string;
  readonly heading: string;
  readonly scope: string;
  readonly action: MoneyAction<InvoiceCreateDraft>;
  readonly gateReasonKey: string | undefined;
  readonly onClose: () => void;
  /** The draft was made after this dialog was closed: the page may say so and read again, but must not move or close another dialog. */
  readonly onLate: (noticeKey: string, number: string) => void;
}

export function CustomerInvoiceDialog(props: DialogProps) {
  const t = useT();
  const read = useCustomerStatement(props.customerId, wholeLedger);
  const source = ((): Source => {
    if (read.result === undefined) return { kind: 'loading' };
    if (read.result.kind === 'offline') return { kind: 'offline' };
    if (read.result.kind !== 'ok') return { kind: 'failed', retry: read.refresh };
    const { entries, estimated } = read.result.data;
    const choices = entries.flatMap((entry) => {
      if (entry.type !== 'charge_posted' || entry.reversed || entry.charge_id === null || entry.charge_kind === 'tax') return [];
      const kind = entry.charge_kind === null ? t('common.state.qualifier.billed') : t('rf.charge.kind', { kind: entry.charge_kind });
      const name = entry.rental_id === null ? kind : `${kind} · ${rentalLabel(entry.rental_id)}`;
      return [{ id: entry.charge_id, name, on: entry.posted_on, amountPaise: entry.effect_paise }];
    });
    const excluded = estimated.map((item) => ({
      id: item.source === 'proposed_charge' ? item.charge_id : item.rental_line_id,
      name: `${t('rf.charge.kind', { kind: item.source === 'late_estimate' ? 'late_fee' : item.kind })} · ${rentalLabel(item.rental_id)}`,
      amountPaise: item.amount_paise,
      awaitingApproval: item.source === 'proposed_charge',
    }));
    // The server lists newest first; a bill reads oldest first.
    return { kind: 'ready', choices: choices.reverse(), excluded };
  })();
  return <Picker {...props} source={source} onStale={read.refresh} />;
}

export function RentalInvoiceDialog({ rental, money, onStale, ...props }: DialogProps & { readonly rental: RentalDetail; readonly money: RentalMoney; readonly onStale: () => void }) {
  const t = useT();
  const nameOf = (kind: RentalMoney['charges'][number]['kind'], lineId: string | null): string => {
    const unit = unitById(rental.lines, lineId);
    return unit === undefined ? t('rf.charge.kind', { kind }) : `${t('rf.charge.kind', { kind })} · ${unit}`;
  };
  const choices = money.charges
    .filter((charge) => charge.state === 'posted' && charge.kind !== 'tax')
    .map((charge) => ({ id: charge.charge_id, name: nameOf(charge.kind, charge.rental_line_id), on: charge.effective_from, amountPaise: charge.amount_paise }));
  const estimatedIds = new Set(money.estimated.flatMap((item) => (item.source === 'proposed_charge' ? [item.charge_id] : [])));
  const excluded = [
    ...money.estimated.map((item) => {
      if (item.source === 'late_estimate') return { id: item.rental_line_id, name: nameOf('late_fee', item.rental_line_id), amountPaise: item.amount_paise, awaitingApproval: false };
      const lineId = money.charges.find((charge) => charge.charge_id === item.charge_id)?.rental_line_id ?? null;
      return { id: item.charge_id, name: nameOf(item.kind, lineId), amountPaise: item.amount_paise, awaitingApproval: true };
    }),
    // A proposal left on a cancelled rental is no longer an estimate, but it is still not billed.
    ...money.charges
      .filter((charge) => charge.state === 'proposed' && !estimatedIds.has(charge.charge_id))
      .map((charge) => ({ id: charge.charge_id, name: nameOf(charge.kind, charge.rental_line_id), amountPaise: charge.amount_paise, awaitingApproval: false })),
  ];
  return <Picker {...props} rentalId={rental.id} source={{ kind: 'ready', choices, excluded }} onStale={onStale} />;
}

// RF-044, RF-S10 step 1: only billed charges can be ticked; the draft itself is made by the server.
function Picker({ customerId, rentalId, heading, scope, action, gateReasonKey, source, onStale, onClose, onLate }: DialogProps & { readonly rentalId?: string; readonly source: Source; readonly onStale: () => void }) {
  const t = useT();
  const dateText = useOrgDateText();
  const navigate = useNavigate();
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const choices = source.kind === 'ready' ? source.choices : [];
  const excluded = source.kind === 'ready' ? source.excluded : [];
  const chosen = choices.filter((choice) => ticked.has(choice.id));
  const total = chosen.reduce((sum, choice) => sum + choice.amountPaise, 0);
  // The same key with other charges is refused; only a fresh dialog may send again.
  const locked = action.failure?.problem?.code === 'IDEMPOTENCY_KEY_REUSED';
  let reasonKey = gateReasonKey;
  if (reasonKey === undefined && chosen.length === 0) reasonKey = 'rf.invoice.empty';
  if (reasonKey === undefined && chosen.length > maxInvoiceCharges) reasonKey = 'rf.invoice.tooMany';
  if (reasonKey === undefined && locked) reasonKey = 'rf.invoice.earlierAttempt';

  function toggle(id: string, on: boolean): void {
    setTicked((previous) => {
      const next = new Set(previous);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async function submit(): Promise<void> {
    if (reasonKey !== undefined || action.pending) return;
    const payload = { customer_id: customerId, ...(rentalId === undefined ? {} : { rental_id: rentalId }), charge_ids: chosen.map((choice) => choice.id) };
    const outcome = await action.run(scope, payload);
    if (outcome?.kind === 'rejected') onStale();
    if (outcome?.kind !== 'committed') return;
    const invoiceId = outcome.result?.['invoice_id'];
    const leftOut = outcome.result?.['excluded_charge_ids'];
    const moneyNotice = Array.isArray(leftOut) && leftOut.length > 0 ? 'rf.invoice.createdLeftOut' : 'rf.invoice.created';
    if (!mounted.current) {
      const number = outcome.result?.['number'];
      onLate(moneyNotice, typeof number === 'string' ? number : '');
      return;
    }
    onClose();
    if (typeof invoiceId !== 'string') return;
    await navigate({ to: '/finance/invoices/$invoiceId', params: { invoiceId }, state: { moneyNotice } });
  }

  return (
    <Dialog open onOpenChange={(next) => { if (!next) onClose(); }}>
      <DialogContent className="max-h-dvh overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t('rf.invoice.new')}</DialogTitle>
          <DialogDescription>{`${heading} · ${t('rf.invoice.select')}`}</DialogDescription>
        </DialogHeader>
        <DraftMarker />
        {source.kind === 'loading' ? <LoadingSkeleton shape="line" count={3} /> : null}
        {source.kind === 'offline' ? <p role="status" className="text-body">{t('rf.offline.unavailable')}</p> : null}
        {source.kind === 'failed' ? <ErrorState variant="inline" onRetry={source.retry} /> : null}
        {source.kind === 'ready' && choices.length === 0 ? <p role="status" className="text-body">{t('rf.invoice.empty')}</p> : null}
        {choices.length === 0 ? null : (
          <ul className="flex flex-col gap-2">
            {choices.map((choice) => (
              <li key={choice.id} className="flex items-center gap-2 border-b border-border pb-2">
                <Checkbox id={`invoice-charge-${choice.id}`} checked={ticked.has(choice.id)} onCheckedChange={(next) => { toggle(choice.id, next === true); }} />
                <Label htmlFor={`invoice-charge-${choice.id}`} className="flex flex-wrap items-baseline gap-2">
                  <span className="text-body">{choice.name}</span>
                  <span className="text-caption text-muted-foreground">{dateText(choice.on)}</span>
                  <MoneyAmount paise={choice.amountPaise} />
                </Label>
              </li>
            ))}
          </ul>
        )}
        {choices.length === 0 ? null : (
          <p role="status" className="flex flex-wrap items-baseline gap-2 text-label">
            <span>{t('rf.invoice.total')}</span>
            <MoneyAmount paise={total} />
          </p>
        )}
        {excluded.length === 0 ? null : (
          <section aria-labelledby="invoice-excluded" className="flex flex-col gap-2">
            <h3 id="invoice-excluded" className="text-label">
              {t('rf.invoice.excluded', { count: excluded.length })}
            </h3>
            <ul className="flex flex-col gap-2">
              {excluded.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center gap-2">
                  <StateBadge {...badges.estimated} />
                  <span className="text-body">{item.name}</span>
                  <MoneyAmount paise={item.amountPaise} />
                  {item.awaitingApproval ? <StateBadge {...badges.awaitingApproval} /> : null}
                </li>
              ))}
            </ul>
          </section>
        )}
        {action.failure === undefined ? null : (
          <p role="alert" className="text-caption text-danger-subtle-foreground">
            {t(invoiceFailureKey(action.failure))}
          </p>
        )}
        <DialogFooter>
          <DisabledReason variant="inline" disabled={reasonKey !== undefined}>
            <DisabledReason.Target>
              <Button aria-busy={action.pending ? true : undefined} onClick={() => { void submit(); }}>
                {t(action.pending ? 'rf.invoice.creating' : 'rf.invoice.create')}
              </Button>
            </DisabledReason.Target>
            <DisabledReason.Text>{reasonKey === undefined ? '' : t(reasonKey)}</DisabledReason.Text>
          </DisabledReason>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
