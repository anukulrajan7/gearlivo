import type { InvoiceDetail } from '@gearlivo/contracts';
import { useInvoice, useInvoiceDownload, useMoneyAbilities, useMoneyCommands, useSyncStatus } from '@gearlivo/sdk/react';
import { Button, DisabledReason, ErrorState, LoadingSkeleton, MoneyAmount, OrgDate, Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow, useT } from '@gearlivo/ui-web';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { NotAvailable } from '../not-available.tsx';
import { useOrgDateText } from '../org-date.ts';
import { PageHeader, useHomeCrumb } from '../page-header.tsx';
import { rentalLabel } from '../rentals/labels.ts';
import { useOnlineGate } from '../use-command-gate.ts';
import { useMoneyAction } from '../use-money-action.ts';
import { DraftMarker } from './draft-marker.tsx';
import { pdfFailureKey } from './invoice-failure.ts';
import { useMoneyNotice } from './money-notice.ts';
import { usePdfWait } from './use-pdf-wait.ts';

// RF-S10: one draft as it was when it was made. Figures are read online and never cached (RF-043).
export function InvoiceView({ invoiceId }: { readonly invoiceId: string }) {
  const t = useT();
  const home = useHomeCrumb();
  const abilities = useMoneyAbilities();
  const commands = useMoneyCommands();
  const connected = useSyncStatus().input.connected;
  const read = useInvoice(invoiceId);
  const render = useMoneyAction(commands.invoice.renderPdf);
  const renderScope = `invoice.renderPdf:${invoiceId}`;
  const rendering = render.pendingFor(renderScope);
  const renderFailure = render.failureFor(renderScope);
  const arrived = useMoneyNotice();

  const fresh = read.result?.kind === 'ok' ? read.result.data : undefined;
  const [kept, setKept] = useState(fresh);
  if (fresh !== undefined && fresh !== kept) setKept(fresh);

  const ready = (kept?.documents.length ?? 0) > 0;
  const wait = usePdfWait(ready, read.refresh);
  // RF-051: a draft for one rental is also open to operations; a customer-wide draft is not.
  const gate = useOnlineGate(kept?.rental_id === null ? abilities.draftCustomerInvoice : abilities.draftRentalInvoice);
  const gateReasonKey = gate.reason === 'needs-connection' ? 'common.offline.needsConnection' : gate.reasonKey;

  if (read.result?.kind === 'forbidden') return <NotAvailable variant="403" />;
  if (read.result?.kind === 'missing') return <NotAvailable variant="404" />;

  const offline = !connected || read.result?.kind === 'offline';
  const failed = read.result !== undefined && read.result.kind !== 'ok' && read.result.kind !== 'offline';
  const title = kept?.number ?? t('rf.invoice.title');
  const parent = abilities.readLedger ? { label: t('shl.nav.finance'), to: '/finance' as const } : { label: t('gp.list.title'), to: '/rentals' as const };

  const noFileKey = wait.state === 'idle' ? 'rf.invoice.notRendered' : 'rf.invoice.notReady';

  async function createPdf(): Promise<void> {
    const outcome = await render.run(renderScope, { invoice_id: invoiceId });
    if (outcome?.kind === 'committed') wait.start();
  }

  return (
    <>
      <PageHeader crumbs={[home, parent, { label: title }]} title={title} />
      <DraftMarker />
      {arrived === undefined || kept === undefined ? null : <p role="status" className="text-body">{t(arrived, { number: kept.number })}</p>}
      {offline ? <p role="status" className="text-body">{t('rf.offline.unavailable')}</p> : null}
      {offline && connected ? <ErrorState variant="inline" onRetry={read.refresh} /> : null}
      {!offline && read.loading ? <LoadingSkeleton shape="row" count={3} /> : null}
      {!offline && failed ? <ErrorState variant="inline" onRetry={read.refresh} /> : null}
      {!offline && fresh !== undefined ? <Preview invoice={fresh} /> : null}
      <div className="flex flex-wrap items-start gap-2">
        {ready ? null : (
          <DisabledReason variant="inline" disabled={gateReasonKey !== undefined}>
            <DisabledReason.Target>
              <Button
                aria-busy={rendering || wait.state === 'waiting' ? true : undefined}
                onClick={() => {
                  if (!rendering && wait.state !== 'waiting') void createPdf();
                }}
              >
                {t('rf.invoice.render')}
              </Button>
            </DisabledReason.Target>
            <DisabledReason.Text>{gateReasonKey === undefined ? '' : t(gateReasonKey)}</DisabledReason.Text>
          </DisabledReason>
        )}
        <Download invoiceId={invoiceId} blockedKey={gateReasonKey ?? (ready ? undefined : noFileKey)} />
      </div>
      <div role="status" className="flex flex-wrap items-center gap-2 text-body">
        {ready ? <p>{t('rf.invoice.rendered')}</p> : null}
        {wait.state === 'waiting' ? <p>{t('rf.invoice.rendering')}</p> : null}
        {wait.state === 'slow' ? (
          <>
            <p>{t('rf.invoice.slow')}</p>
            <Button variant="outline" size="sm" onClick={read.refresh}>
              {t('rf.invoice.checkAgain')}
            </Button>
          </>
        ) : null}
      </div>
      {renderFailure === undefined || ready ? null : (
        <p role="alert" className="text-caption text-danger-subtle-foreground">
          {t(pdfFailureKey(renderFailure))}
        </p>
      )}
      <p className="text-caption text-muted-foreground">{t('rf.invoice.language')}</p>
    </>
  );
}

// The link lives two minutes, so it is asked for on the click and never kept.
function Download({ invoiceId, blockedKey }: { readonly invoiceId: string; readonly blockedKey: string | undefined }) {
  const t = useT();
  const download = useInvoiceDownload();
  const [failed, setFailed] = useState(false);

  async function open(): Promise<void> {
    setFailed(false);
    const result = await download(invoiceId);
    if (result.kind !== 'ok') {
      setFailed(true);
      return;
    }
    const link = document.createElement('a');
    link.href = result.data.url;
    link.download = '';
    link.click();
  }

  return (
    <div className="flex flex-col gap-2">
      <DisabledReason variant="inline" disabled={blockedKey !== undefined}>
        <DisabledReason.Target>
          <Button
            variant="outline"
            onClick={() => {
              if (blockedKey === undefined) void open();
            }}
          >
            {t('rf.invoice.download')}
          </Button>
        </DisabledReason.Target>
        <DisabledReason.Text>{blockedKey === undefined ? '' : t(blockedKey)}</DisabledReason.Text>
      </DisabledReason>
      {failed ? (
        <p role="alert" className="text-caption text-danger-subtle-foreground">
          {t('rf.invoice.downloadFailed')}
        </p>
      ) : null}
    </div>
  );
}

// RF-044, RF-046, RF-048: the snapshot, with no tax line anywhere.
function Preview({ invoice }: { readonly invoice: InvoiceDetail }) {
  const t = useT();
  const dateText = useOrgDateText();
  const { customer } = invoice;

  function statusOf(line: InvoiceDetail['lines'][number]): string {
    if (line.return_status === 'not_returned') return t('rf.invoice.notReturned');
    return line.returned_on === null ? '—' : t('rf.invoice.returned', { date: dateText(line.returned_on) });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <p className="flex flex-wrap items-baseline gap-2 text-title-card">
          <span>{customer.name}</span>
          <span className="text-caption text-muted-foreground">
            <OrgDate value={invoice.issued_on} kind="date" />
          </span>
          {invoice.rental_id === null ? null : (
            <Link to="/rentals/$rentalId" params={{ rentalId: invoice.rental_id }} className="text-link underline">
              {rentalLabel(invoice.rental_id)}
            </Link>
          )}
        </p>
        {customer.billing_address === null ? null : <p className="text-body">{customer.billing_address}</p>}
        {customer.gstin === null ? null : <p className="text-body">{t('rf.invoice.gstin', { gstin: customer.gstin })}</p>}
      </div>
      <Table>
        <TableCaption className="sr-only">{t('rf.invoice.lines')}</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>{t('rf.invoice.column.line')}</TableHead>
            <TableHead>{t('rf.invoice.column.status')}</TableHead>
            <TableHead>{t('rf.invoice.column.amount')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {invoice.lines.map((line) => (
            <TableRow key={line.charge_id}>
              <TableCell>
                <div className="flex flex-wrap items-baseline gap-2">
                  <span>{line.asset === null ? t('rf.charge.kind', { kind: line.kind }) : `${t('rf.charge.kind', { kind: line.kind })} · ${line.asset.business_id} ${line.asset.model}`}</span>
                  {invoice.rental_id === null ? <span className="text-caption text-muted-foreground">{rentalLabel(line.rental_id)}</span> : null}
                </div>
              </TableCell>
              <TableCell>{statusOf(line)}</TableCell>
              <TableCell>
                <MoneyAmount paise={line.amount_paise} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p data-invoice-total="" className="flex flex-wrap items-baseline gap-2 text-title-card">
        <span>{t('rf.invoice.total')}</span>
        <MoneyAmount paise={invoice.total_paise} variant="emphasis" />
      </p>
      <p className="text-body">{t('rf.invoice.noTax')}</p>
    </div>
  );
}
