import type { CustomerStatement, StatementEntry } from '@gearlivo/contracts';
import { useCustomerStatement } from '@gearlivo/sdk/react';
import type { StatementRange } from '@gearlivo/sdk';
import { Button, EmptyState, ErrorState, LoadingSkeleton, MoneyAmount, OrgDate, ReversedMark, StateBadge, Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow, useT } from '@gearlivo/ui-web';
import { Link } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';
import { useOrgDateText } from '../org-date.ts';
import { rentalLabel } from '../rentals/labels.ts';
import { badges, useMoneyText } from '../rentals/money-text.ts';
import type { ReverseTarget } from '../rentals/reverse-dialog.tsx';
import type { CommandGate } from '../use-command-gate.ts';

interface StatementEntriesProps {
  readonly customerId: string;
  readonly range: StatementRange;
  /** Changes after a payment or a reversal, so the entries are read again. */
  readonly version: number;
  /** The server's name for the customer, which this device may not have synced yet. */
  readonly onCustomerName: (name: string) => void;
  readonly reverseChargeGate: CommandGate | undefined;
  readonly reversePaymentGate: CommandGate | undefined;
  readonly onReverse: (target: ReverseTarget) => void;
}

// RF-039, RF-040: newest first with the running net the server counted; a reversed entry says so in words and its reversal has its own row.
export function StatementEntries({ customerId, range, version, onCustomerName, ...rows }: StatementEntriesProps) {
  const t = useT();
  const read = useCustomerStatement(customerId, range);
  const seen = useRef(version);
  const refresh = read.refresh;
  useEffect(() => {
    if (seen.current === version) return;
    seen.current = version;
    refresh();
  }, [version, refresh]);
  const customerName = read.result?.kind === 'ok' ? read.result.data.customer_name : undefined;
  useEffect(() => {
    if (customerName !== undefined) onCustomerName(customerName);
  }, [customerName, onCustomerName]);

  if (read.loading) return <LoadingSkeleton shape="row" count={3} />;
  if (read.result?.kind !== 'ok') return <ErrorState variant="inline" onRetry={read.refresh} />;
  return (
    <>
      <Estimates items={read.result.data.estimated} />
      <Entries statement={read.result.data} caption={t('rf.statement.entries')} {...rows} />
    </>
  );
}

// RF-055: what is not billed yet has its own group, outside the entries and their running net.
function Estimates({ items }: { readonly items: CustomerStatement['estimated'] }) {
  const t = useT();
  if (items.length === 0) return null;
  return (
    <div role="group" aria-labelledby="statement-estimates" data-statement-estimates="" className="flex flex-col gap-2">
      <h2 id="statement-estimates" className="flex flex-wrap items-baseline gap-2 text-label">
        {t('common.state.qualifier.estimated')}
        <span className="text-caption text-muted-foreground">{t('rf.ledgerSum.notInDue')}</span>
      </h2>
      <ul className="flex flex-col gap-2">
        {items.map((item) => (
          <li key={item.source === 'proposed_charge' ? item.charge_id : item.rental_line_id} className="flex flex-wrap items-center gap-2 border-b border-border pb-2">
            <StateBadge {...badges.estimated} />
            <span className="text-body">{t('rf.charge.kind', { kind: item.source === 'late_estimate' ? 'late_fee' : item.kind })}</span>
            {item.source === 'late_estimate' ? <span className="text-caption text-muted-foreground">{t('rf.charge.latePeriods', { n: item.late_periods })}</span> : null}
            <Link to="/rentals/$rentalId" params={{ rentalId: item.rental_id }} className="text-link underline">
              {rentalLabel(item.rental_id)}
            </Link>
            <MoneyAmount paise={item.amount_paise} />
            {item.source === 'proposed_charge' ? <StateBadge {...badges.awaitingApproval} /> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Entries({ statement, caption, reverseChargeGate, reversePaymentGate, onReverse }: Pick<StatementEntriesProps, 'reverseChargeGate' | 'reversePaymentGate' | 'onReverse'> & { readonly statement: CustomerStatement; readonly caption: string }) {
  const t = useT();
  const money = useMoneyText();
  const dateText = useOrgDateText();

  function nameOf(entry: StatementEntry): string {
    if (entry.qualifier === 'billed') return entry.charge_kind === null ? t('common.state.qualifier.billed') : t('rf.charge.kind', { kind: entry.charge_kind });
    return entry.payment_method === null ? t('common.state.qualifier.collected') : t('rf.payment.method', { method: entry.payment_method });
  }

  function reversalOf(entry: StatementEntry): { readonly target: ReverseTarget; readonly gate: CommandGate } | undefined {
    if (entry.reversed || entry.type === 'reversal') return undefined;
    const name = entry.reference === null ? nameOf(entry) : `${nameOf(entry)} ${entry.reference}`;
    const amountPaise = Math.abs(entry.effect_paise);
    const what = `${name} · ${money(amountPaise)}`;
    if (entry.type === 'payment_recorded') {
      return reversePaymentGate === undefined ? undefined : { gate: reversePaymentGate, target: { type: 'payment', id: entry.entry_id, amountPaise, what, on: dateText(entry.posted_on) } };
    }
    return reverseChargeGate === undefined || entry.charge_id === null ? undefined : { gate: reverseChargeGate, target: { type: 'charge', id: entry.charge_id, amountPaise, what, on: dateText(entry.posted_on) } };
  }

  const opening = (
    <>
      <span>{t('rf.statement.opening')}</span> <MoneyAmount paise={statement.opening_net_paise} />
    </>
  );
  if (statement.entries.length === 0) {
    return (
      <EmptyState>
        <EmptyState.Title>{t('rf.statement.empty')}</EmptyState.Title>
        <p className="flex flex-wrap items-baseline gap-2 text-body">{opening}</p>
      </EmptyState>
    );
  }
  const actions = reverseChargeGate !== undefined || reversePaymentGate !== undefined;

  return (
    <>
      <Table>
        <TableCaption className="sr-only">{caption}</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>{t('rf.statement.column.date')}</TableHead>
            <TableHead>{t('rf.statement.column.entry')}</TableHead>
            <TableHead>{t('rf.statement.column.reference')}</TableHead>
            <TableHead>{t('rf.statement.column.amount')}</TableHead>
            <TableHead>{t('rf.statement.column.running')}</TableHead>
            {actions ? <TableHead>{t('rf.statement.column.actions')}</TableHead> : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {statement.entries.map((entry) => {
            const reversal = reversalOf(entry);
            return (
              <TableRow key={entry.entry_id}>
                <TableCell>
                  <OrgDate value={entry.posted_on} kind="date" />
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap items-center gap-2">
                    <StateBadge {...badges[entry.qualifier]} />
                    <span>{entry.type === 'reversal' ? t('rf.statement.reversalOf', { what: nameOf(entry) }) : nameOf(entry)}</span>
                    {entry.reversed ? <ReversedMark label={t('rf.statement.reversed')} /> : null}
                  </div>
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap items-center gap-2">
                    {entry.reference === null ? null : <span>{entry.reference}</span>}
                    {entry.rental_id === null ? null : (
                      <Link to="/rentals/$rentalId" params={{ rentalId: entry.rental_id }} className="text-link underline">
                        {rentalLabel(entry.rental_id)}
                      </Link>
                    )}
                  </div>
                </TableCell>
                <TableCell>
                  <MoneyAmount paise={entry.effect_paise} />
                </TableCell>
                <TableCell>
                  <MoneyAmount paise={entry.running_net_paise} />
                </TableCell>
                {actions ? (
                  <TableCell>
                    {reversal === undefined ? null : (
                      <Button
                        variant="outline"
                        size="sm"
                        aria-label={t('rf.reverse.buttonFor', { what: reversal.target.what })}
                        aria-disabled={reversal.gate.allowed ? undefined : true}
                        onClick={() => {
                          if (reversal.gate.allowed) onReverse(reversal.target);
                        }}
                      >
                        {t('rf.reverse.action')}
                      </Button>
                    )}
                  </TableCell>
                ) : null}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <p data-opening-balance="" className="flex flex-wrap items-baseline gap-2 text-body">
        {opening}
      </p>
    </>
  );
}
