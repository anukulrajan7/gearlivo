import type { CustomerBalance } from '@gearlivo/contracts';
import { MoneyAmount, useT } from '@gearlivo/ui-web';
import type { ReactNode } from 'react';
import { useMoneyText } from '../rentals/money-text.ts';

function Tile({ id, title, paise, note, children }: { readonly id: string; readonly title: string; readonly paise: number; readonly note: string; readonly children?: ReactNode }) {
  return (
    <div role="group" aria-labelledby={`statement-${id}`} data-money-group={id} className="flex flex-col gap-2 rounded-md border border-border bg-card p-4">
      <h2 id={`statement-${id}`} className="flex flex-wrap items-baseline gap-2 text-label">
        {title}
        <span className="text-caption text-muted-foreground">{note}</span>
      </h2>
      <MoneyAmount paise={paise} variant="emphasis" />
      {children}
    </div>
  );
}

// RF-060, RF-055, RF-064: one ledger sum, then billed, collected and due; estimates and deposits stand apart and are in no total.
export function BalanceTiles({ balance }: { readonly balance: CustomerBalance }) {
  const t = useT();
  const money = useMoneyText();
  const gst = t(balance.includes_tax ? 'rf.gst.incl' : 'rf.gst.excl');
  const inCredit = balance.net_paise < 0;
  const figures = { due: money(balance.due_paise), billed: money(balance.billed_paise), collected: money(balance.collected_paise), credit: money(balance.credit_paise) };
  return (
    <section aria-label={t('rf.statement.balance')} className="flex flex-col gap-4">
      <p data-ledger-sum="" className="flex flex-wrap items-baseline gap-2 text-title-card">
        {t(inCredit ? 'rf.ledgerSum.credit' : 'rf.ledgerSum.dueNow', figures)}
        <span className="text-caption text-muted-foreground">{gst}</span>
      </p>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Tile id="billed" title={t('common.state.qualifier.billed')} paise={balance.billed_paise} note={gst} />
        <Tile id="collected" title={t('common.state.qualifier.collected')} paise={balance.collected_paise} note={gst} />
        <Tile id={inCredit ? 'credit' : 'due'} title={t(inCredit ? 'rf.statement.credit' : 'rf.statement.due')} paise={inCredit ? balance.credit_paise : balance.due_paise} note={gst} />
        <Tile id="estimated" title={t('common.state.qualifier.estimated')} paise={balance.estimated_paise} note={t('rf.ledgerSum.notInDue')}>
          <p className="text-caption text-muted-foreground">{t('rf.statement.estimatedNote')}</p>
        </Tile>
      </div>
      {balance.deposit_held_paise === 0 ? null : <p data-money-group="deposit" className="text-body">{t('rf.statement.depositNote', { amount: money(balance.deposit_held_paise) })}</p>}
    </section>
  );
}
