import type { RentalMoney } from '@gearlivo/contracts';
import type { RentalDetail } from '@gearlivo/sdk';
import { useInvoices, useMoneyAbilities, useMoneyCommands, useSyncStatus } from '@gearlivo/sdk/react';
import { Button, DisabledReason, ErrorState, LoadingSkeleton, MoneyAmount, OrgDate, useT } from '@gearlivo/ui-web';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useOnlineGate } from '../use-command-gate.ts';
import { useMoneyAction } from '../use-money-action.ts';
import { CustomerInvoiceDialog, RentalInvoiceDialog } from './invoice-dialog.tsx';

const listSize = 50;

interface RentalScope {
  readonly rental: RentalDetail;
  /** Undefined until the money was read once; a draft cannot be picked before that. */
  readonly money: RentalMoney | undefined;
  readonly onStale: () => void;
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
  const [late, setLate] = useState<{ readonly key: string; readonly number: string } | undefined>(undefined);
  const rentalId = rentalScope?.rental.id;
  const read = useInvoices(rentalId === undefined ? { customerId, limit: listSize } : { rentalId, limit: listSize });

  if (read.result?.kind === 'forbidden') return null;

  const scope = `invoice.createDraft:${rentalId ?? customerId}`;
  const gateReasonKey = gate.reason === 'needs-connection' ? 'common.offline.needsConnection' : gate.reasonKey;
  const reasonKey = gateReasonKey ?? (rentalScope !== undefined && rentalScope.money === undefined ? 'rf.offline.unavailable' : undefined);
  const titleId = `invoice-drafts-${rentalId ?? customerId}`;
  const Title = rentalScope === undefined ? 'h2' : 'h3';
  const offline = !connected || read.result?.kind === 'offline';
  const items = read.result?.kind === 'ok' ? read.result.data.items : undefined;

  function close(): void {
    setOpen(false);
    read.refresh();
  }

  function sayLate(key: string, number: string): void {
    setLate({ key, number });
    read.refresh();
  }

  const dialog = { customerId, heading, scope, action: create, gateReasonKey, onClose: close, onLate: sayLate };

  return (
    <div className="flex flex-col gap-2" data-invoice-drafts="">
      <Title id={titleId} className="text-label">
        {t('rf.invoice.drafts')}
      </Title>
      <div>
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
      {late === undefined ? null : <p role="status" className="text-body">{t(late.key, { number: late.number })}</p>}
      {create.unansweredFor(scope) !== undefined && !open ? <p role="status" className="text-body">{t('rf.invoice.checkList')}</p> : null}
      {offline ? <p role="status" className="text-body">{t('rf.invoice.listOffline')}</p> : null}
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
