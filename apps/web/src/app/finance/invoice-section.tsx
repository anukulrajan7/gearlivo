import type { RentalMoney } from '@gearlivo/contracts';
import type { RentalDetail } from '@gearlivo/sdk';
import { useInvoices, useMoneyAbilities, useMoneyCommands, useSyncStatus } from '@gearlivo/sdk/react';
import { Button, DisabledReason, ErrorState, LoadingSkeleton, MoneyAmount, OrgDate, useT } from '@gearlivo/ui-web';
import { Link } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { useOnlineGate } from '../use-command-gate.ts';
import { failureOfMoney, useMoneyAction, useMoneyAnswer } from '../use-money-action.ts';
import { CustomerInvoiceDialog, RentalInvoiceDialog } from './invoice-dialog.tsx';
import { lateInvoiceReasonKey } from './invoice-failure.ts';
import { mayBeRecorded } from './late-answer.ts';

const listSize = 50;

interface RentalScope {
  readonly rental: RentalDetail;
  /** Undefined until the money was read once; a draft cannot be picked before that. */
  readonly money: RentalMoney | undefined;
  readonly onStale: () => void;
  /** Counts the money panel's retries: each one reads the drafts again too. */
  readonly retries: number;
}

interface InvoiceSectionProps {
  readonly customerId: string;
  readonly heading: string;
  /** Absent for a customer-wide draft. */
  readonly rentalScope?: RentalScope;
}

// RF-044, RF-S10: "New draft invoice" and the drafts already made, for one customer or one rental.
export function InvoiceSection({ customerId, heading, rentalScope }: InvoiceSectionProps) {
  const t = useT();
  const abilities = useMoneyAbilities();
  const commands = useMoneyCommands();
  const connected = useSyncStatus().input.connected;
  const create = useMoneyAction(commands.invoice.createDraft);
  const gate = useOnlineGate(rentalScope === undefined ? abilities.draftCustomerInvoice : abilities.draftRentalInvoice);
  const [open, setOpen] = useState(false);
  const [late, setLate] = useState<{ readonly key: string; readonly number?: string; readonly reasonKey?: string } | undefined>(undefined);
  const rentalId = rentalScope?.rental.id;
  const read = useInvoices(rentalId === undefined ? { customerId, limit: listSize } : { rentalId, limit: listSize });
  const scope = `invoice.createDraft:${rentalId ?? customerId}`;
  const creating = create.sendingFor(scope);
  const buttonRow = useRef<HTMLDivElement>(null);

  const retries = rentalScope?.retries;
  const retried = useRef(retries);
  const refresh = read.refresh;
  useEffect(() => {
    if (retried.current === retries) return;
    retried.current = retries;
    refresh();
  }, [retries, refresh]);

  // An open dialog handles its own answer; after it was closed, the section says it.
  useMoneyAnswer(creating && !open ? create.unansweredFor(scope)?.commandId : undefined, (outcome) => {
    const number = outcome.kind === 'committed' ? outcome.result?.['number'] : undefined;
    const leftOut = outcome.kind === 'committed' ? outcome.result?.['excluded_charge_ids'] : undefined;
    const refusal = failureOfMoney(outcome);
    if (outcome.kind === 'committed') setLate({ key: Array.isArray(leftOut) && leftOut.length > 0 ? 'rf.invoice.createdLeftOut' : 'rf.invoice.created', number: typeof number === 'string' ? number : '' });
    else if (refusal !== undefined) setLate(mayBeRecorded(refusal) ? { key: 'rf.invoice.late.earlierAttempt' } : { key: 'rf.invoice.late.notCreated', reasonKey: lateInvoiceReasonKey(refusal) });
    refresh();
  }, refresh);

  if (read.result?.kind === 'forbidden') return null;

  const gateReasonKey = gate.reason === 'needs-connection' ? 'common.offline.needsConnection' : gate.reasonKey;
  const reasonKey = gateReasonKey ?? (rentalScope !== undefined && rentalScope.money === undefined ? 'rf.offline.unavailable' : creating || create.busy ? 'rf.invoice.stillCreating' : undefined);
  const titleId = `invoice-drafts-${rentalId ?? customerId}`;
  const Title = rentalScope === undefined ? 'h2' : 'h3';
  const offline = !connected || read.result?.kind === 'offline';
  const items = read.result?.kind === 'ok' ? read.result.data.items : undefined;

  function close(): void {
    setOpen(false);
    read.refresh();
  }

  const dialog = { customerId, heading, scope, action: create, gateReasonKey, onClose: close, returnFocus: () => buttonRow.current?.querySelector('button') ?? null };

  return (
    <div className="flex flex-col gap-2" data-invoice-drafts="">
      <Title id={titleId} className="text-label">
        {t('rf.invoice.drafts')}
      </Title>
      <div ref={buttonRow}>
        <DisabledReason variant="inline" disabled={reasonKey !== undefined}>
          <DisabledReason.Target>
            <Button
              variant="outline"
              onClick={() => {
                create.clear();
                setLate(undefined);
                setOpen(true);
              }}
            >
              {t('rf.invoice.new')}
            </Button>
          </DisabledReason.Target>
          <DisabledReason.Text>{reasonKey === undefined ? '' : t(reasonKey)}</DisabledReason.Text>
        </DisabledReason>
      </div>
      {late === undefined ? null : (
        <p role="status" className="text-body">
          {late.reasonKey === undefined ? (
            t(late.key, { number: late.number ?? '' })
          ) : (
            <>
              <span>{t(late.key)}</span> <span>{t(late.reasonKey)}</span>
            </>
          )}
        </p>
      )}
      {create.unansweredFor(scope) !== undefined && !creating && !open ? <p role="status" className="text-body">{t('rf.invoice.checkList')}</p> : null}
      {offline ? <p role="status" className="text-body">{t('rf.invoice.listOffline')}</p> : null}
      {offline && connected ? <ErrorState variant="inline" onRetry={read.refresh} /> : null}
      {!offline && read.loading ? <LoadingSkeleton shape="line" count={2} /> : null}
      {!offline && read.result !== undefined && items === undefined ? <ErrorState variant="inline" onRetry={read.refresh} /> : null}
      {!offline && items?.length === 0 ? <p className="text-body">{t('rf.invoice.noDrafts')}</p> : null}
      {!offline && items !== undefined && items.length > 0 ? (
        <ul aria-labelledby={titleId} className="flex flex-col gap-2">
          {items.map((item) => (
            <li key={item.invoice_id} className="flex flex-wrap items-center gap-2 border-b border-border pb-2">
              <Link to="/finance/invoices/$invoiceId" params={{ invoiceId: item.invoice_id }} className="text-link underline">
                {item.number}
              </Link>
              <span className="text-caption text-muted-foreground">
                <OrgDate value={item.issued_on} kind="date" />
              </span>
              <span className="text-caption text-muted-foreground">{t('rf.invoice.total')}</span>
              <MoneyAmount paise={item.total_paise} />
            </li>
          ))}
        </ul>
      ) : null}
      {!offline && items?.length === listSize ? <p className="text-caption text-muted-foreground">{t('rf.invoice.newestOnly', { count: listSize })}</p> : null}
      {open && rentalScope === undefined ? <CustomerInvoiceDialog {...dialog} /> : null}
      {open && rentalScope?.money !== undefined ? <RentalInvoiceDialog {...dialog} rental={rentalScope.rental} money={rentalScope.money} onStale={rentalScope.onStale} /> : null}
    </div>
  );
}
