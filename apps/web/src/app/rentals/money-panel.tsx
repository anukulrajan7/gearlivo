import type { ChargeDetail, RentalMoney } from '@gearlivo/contracts';
import { chargeReverseSchema, paymentReverseSchema } from '@gearlivo/contracts';
import type { RentalDetail, Slice2Outcome } from '@gearlivo/sdk';
import { useMoneyAbilities, useMoneyCommands, useRentalMoney, useSyncStatus } from '@gearlivo/sdk/react';
import { Button, DisabledReason, ErrorState, LoadingSkeleton, MoneyAmount, ReversedMark, StateBadge, useT } from '@gearlivo/ui-web';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ChargeReviewSheet } from '../finance/charge-review-sheet.tsx';
import { EntryNotices } from '../finance/entry-notices.tsx';
import { InvoiceSection } from '../finance/invoice-section.tsx';
import { lateReversal, refusedEntry } from '../finance/late-answer.ts';
import type { Notice, NoticeSlot, Notices } from '../finance/late-answer.ts';
import { useMoneyNotice } from '../finance/money-notice.ts';
import { useOrgDateText } from '../org-date.ts';
import { useOnlineGate } from '../use-command-gate.ts';
import type { CommandGate } from '../use-command-gate.ts';
import { failureOfMoney, useMoneyAction, useMoneyAnswer } from '../use-money-action.ts';
import type { MoneyOutcome } from '../use-money-action.ts';
import { ChargeDialog } from './charge-dialog.tsx';
import { EarlierAttemptDialog } from './earlier-attempt-dialog.tsx';
import type { EarlierAttempt } from './earlier-attempt-dialog.tsx';
import { rentalLabel } from './labels.ts';
import { badges, unitById, useMoneyText } from './money-text.ts';
import { PaymentDialog } from './payment-dialog.tsx';
import { ReverseDialog } from './reverse-dialog.tsx';
import type { ReverseInput, ReverseTarget } from './reverse-dialog.tsx';

const chargeableStatuses = ['reserved', 'active', 'partially_returned', 'completed'];

type Open = 'payment' | 'charge' | undefined;

// RF-054: offline is named with the shared offline copy; other gate reasons keep their own.
function reasonOf(gate: CommandGate): string | undefined {
  return gate.reason === 'needs-connection' ? 'common.offline.needsConnection' : gate.reasonKey;
}

function ActionButton({ label, reasonKey, onClick }: { readonly label: string; readonly reasonKey: string | undefined; readonly onClick: (button: HTMLElement) => void }) {
  const t = useT();
  return (
    <DisabledReason variant="inline" disabled={reasonKey !== undefined}>
      <DisabledReason.Target>
        <Button variant="outline" onClick={(event) => { onClick(event.currentTarget); }}>
          {label}
        </Button>
      </DisabledReason.Target>
      <DisabledReason.Text>{reasonKey === undefined ? '' : t(reasonKey)}</DisabledReason.Text>
    </DisabledReason>
  );
}

function Group({ id, title, total, gstKey, suffix, children }: { readonly id: string; readonly title: string; readonly total?: number; readonly gstKey?: string; readonly suffix?: string; readonly children?: ReactNode }) {
  const t = useT();
  return (
    <div role="group" aria-labelledby={`money-${id}`} data-money-group={id} className="flex flex-col gap-2">
      <h3 id={`money-${id}`} className="flex flex-wrap items-baseline gap-2 text-label">
        {title}
        {total === undefined ? null : <MoneyAmount paise={total} />}
        {gstKey === undefined ? null : <span className="text-caption text-muted-foreground">{t(gstKey)}</span>}
        {suffix === undefined ? null : <span className="text-caption text-muted-foreground">{suffix}</span>}
      </h3>
      {children === undefined ? null : <ul className="flex flex-col gap-2">{children}</ul>}
    </div>
  );
}

function Row({ children }: { readonly children: ReactNode }) {
  return <li className="flex flex-wrap items-center gap-2 border-b border-border pb-2">{children}</li>;
}

function ReverseButton({ what, gate, onClick }: { readonly what: string; readonly gate: CommandGate; readonly onClick: () => void }) {
  const t = useT();
  return (
    <Button variant="outline" size="sm" aria-label={t('rf.reverse.buttonFor', { what })} aria-disabled={gate.allowed ? undefined : true} onClick={() => { if (gate.allowed) onClick(); }}>
      {t('rf.reverse.action')}
    </Button>
  );
}

function ReviewButton({ what, onClick }: { readonly what: string; readonly onClick: () => void }) {
  const t = useT();
  return (
    <Button variant="outline" size="sm" aria-label={t('rf.review.openFor', { what })} onClick={onClick}>
      {t('rf.review.open')}
    </Button>
  );
}

interface LedgerProps {
  readonly rental: RentalDetail;
  readonly data: RentalMoney;
  readonly reverseChargeGate: CommandGate | undefined;
  readonly reversePaymentGate: CommandGate | undefined;
  readonly onReverse: (target: ReverseTarget) => void;
  readonly onReview: (chargeId: string) => void;
}

// RF-060, RF-055, RF-064: one ledger sum, then the groups; estimates and deposits are never part of the due.
function Ledger({ rental, data, reverseChargeGate, reversePaymentGate, onReverse, onReview }: LedgerProps) {
  const t = useT();
  const money = useMoneyText();
  const dateText = useOrgDateText();
  const gstKey = data.includes_tax ? 'rf.gst.incl' : 'rf.gst.excl';
  const billed = data.charges.filter((charge) => charge.state === 'posted' || charge.state === 'reversed');
  const estimatedIds = new Set(data.estimated.map((item) => (item.source === 'proposed_charge' ? item.charge_id : '')));
  // A proposal left on a cancelled rental is no longer an estimate, but it stays visible.
  const stranded = data.charges.filter((charge) => charge.state === 'proposed' && !estimatedIds.has(charge.charge_id));
  const empty = billed.length + data.payments.length + data.estimated.length + stranded.length === 0 && data.deposit_held_paise === 0;
  if (empty) return <p className="text-body">{t('rf.rental.empty')}</p>;

  const nameOf = (kind: ChargeDetail['kind'], lineId: string | null): string => {
    const unit = unitById(rental.lines, lineId);
    return unit === undefined ? t('rf.charge.kind', { kind }) : `${t('rf.charge.kind', { kind })} · ${unit}`;
  };
  const figures = { due: money(data.due_paise), billed: money(data.billed_paise), collected: money(data.collected_paise), credit: money(data.credit_paise) };

  return (
    <>
      <p data-ledger-sum="" className="flex flex-wrap items-baseline gap-2 text-title-card">
        {t(data.net_paise < 0 ? 'rf.ledgerSum.credit' : 'rf.ledgerSum.dueNow', figures)}
        <span className="text-caption text-muted-foreground">{t(gstKey)}</span>
      </p>
      {billed.length === 0 ? null : (
        <Group id="billed" title={t('common.state.qualifier.billed')} total={data.billed_paise} gstKey={gstKey}>
          {billed.map((charge) => {
            const what = `${nameOf(charge.kind, charge.rental_line_id)} · ${money(charge.amount_paise)}`;
            return (
              <Row key={charge.charge_id}>
                <StateBadge {...badges.billed} />
                <span className="text-body">{nameOf(charge.kind, charge.rental_line_id)}</span>
                <span className="text-caption text-muted-foreground">{dateText(charge.effective_from)}</span>
                <MoneyAmount paise={charge.amount_paise} />
                {charge.self_approved ? <StateBadge {...badges.selfApproved} /> : null}
                {charge.state === 'reversed' ? <ReversedMark label={t('rf.statement.reversed')} /> : null}
                {charge.state === 'posted' && reverseChargeGate !== undefined ? (
                  <ReverseButton what={what} gate={reverseChargeGate} onClick={() => { onReverse({ type: 'charge', id: charge.charge_id, amountPaise: charge.amount_paise, what, on: dateText(charge.effective_from) }); }} />
                ) : null}
              </Row>
            );
          })}
        </Group>
      )}
      {data.payments.length === 0 ? null : (
        <Group id="collected" title={t('common.state.qualifier.collected')} total={data.collected_paise} gstKey={gstKey}>
          {data.payments.map((payment) => {
            const method = t('rf.payment.method', { method: payment.method });
            const name = payment.reference === null ? method : `${method} ${payment.reference}`;
            const what = `${name} · ${money(payment.amount_paise)}`;
            return (
              <Row key={payment.payment_id}>
                <StateBadge {...badges.collected} />
                <span className="text-body">{name}</span>
                <span className="text-caption text-muted-foreground">{dateText(payment.received_on ?? payment.posted_on)}</span>
                <MoneyAmount paise={payment.amount_paise} />
                {payment.reversed ? <ReversedMark label={t('rf.statement.reversed')} /> : null}
                {!payment.reversed && reversePaymentGate !== undefined ? (
                  <ReverseButton what={what} gate={reversePaymentGate} onClick={() => { onReverse({ type: 'payment', id: payment.payment_id, amountPaise: payment.amount_paise, what, on: dateText(payment.received_on ?? payment.posted_on) }); }} />
                ) : null}
              </Row>
            );
          })}
        </Group>
      )}
      {data.estimated.length + stranded.length === 0 ? null : (
        <Group id="estimated" title={t('common.state.qualifier.estimated')} total={data.estimated_paise} gstKey={gstKey} suffix={t('rf.ledgerSum.notInDue')}>
          {data.estimated.map((item) => {
            const charge = item.source === 'proposed_charge' ? data.charges.find((entry) => entry.charge_id === item.charge_id) : undefined;
            return (
              <Row key={item.source === 'proposed_charge' ? item.charge_id : item.rental_line_id}>
                <StateBadge {...badges.estimated} />
                <span className="text-body">
                  {item.source === 'late_estimate' ? nameOf('late_fee', item.rental_line_id) : nameOf(item.kind, charge?.rental_line_id ?? null)}
                </span>
                {item.source === 'late_estimate' ? <span className="text-caption text-muted-foreground">{t('rf.charge.latePeriods', { n: item.late_periods })}</span> : null}
                <MoneyAmount paise={item.amount_paise} />
                {item.source === 'proposed_charge' ? <StateBadge {...badges.awaitingApproval} /> : null}
                {item.source === 'proposed_charge' ? (
                  <ReviewButton what={`${nameOf(item.kind, charge?.rental_line_id ?? null)} · ${money(item.amount_paise)}`} onClick={() => { onReview(item.charge_id); }} />
                ) : null}
              </Row>
            );
          })}
          {stranded.map((charge) => (
            <Row key={charge.charge_id}>
              <span className="text-body">{nameOf(charge.kind, charge.rental_line_id)}</span>
              <MoneyAmount paise={charge.amount_paise} />
              <span className="text-caption text-muted-foreground">{t('rf.charge.cancelledProposal')}</span>
              <ReviewButton what={`${nameOf(charge.kind, charge.rental_line_id)} · ${money(charge.amount_paise)}`} onClick={() => { onReview(charge.charge_id); }} />
            </Row>
          ))}
        </Group>
      )}
      {data.deposit_held_paise === 0 ? null : <Group id="deposit" title={t('rf.rental.deposit')} total={data.deposit_held_paise} suffix={t('rf.ledgerSum.depositApart')} />}
    </>
  );
}

// RF-S09 with RF-S05, RF-S06, RF-S07 and the RF-S08 sheet. Figures are read online and never cached (RF-043); every command is online-only (RF-054).
export function MoneyPanel({ rental }: { readonly rental: RentalDetail }) {
  const t = useT();
  const money = useMoneyText();
  const abilities = useMoneyAbilities();
  const commands = useMoneyCommands();
  const connected = useSyncStatus().input.connected;
  const read = useRentalMoney(rental.id);
  const record = useMoneyAction(commands.payment.record);
  const propose = useMoneyAction(commands.charge.propose);
  const reversePayment = useMoneyAction(commands.payment.reverse);
  const reverseCharge = useMoneyAction(commands.charge.reverse);
  const recordGate = useOnlineGate(abilities.recordRentalPayment);
  const proposeGate = useOnlineGate(abilities.proposeCharge);
  const reversePaymentGate = useOnlineGate(abilities.reversePayment);
  const reverseChargeGate = useOnlineGate(abilities.reverseCharge);
  const [open, setOpen] = useState<Open>(undefined);
  const [earlier, setEarlier] = useState<EarlierAttempt | undefined>(undefined);
  const [target, setTarget] = useState<ReverseTarget | undefined>(undefined);
  const arrived = useMoneyNotice();
  // A notice that arrived with the page is the decision made on the charge page.
  const [notices, setNotices] = useState<Notices>(arrived === undefined ? {} : { charge: [arrived] });
  const [reviewing, setReviewing] = useState<string | undefined>(undefined);
  const noticeRef = useRef<HTMLDivElement>(null);
  // Counts the forms opened and closed on this panel: an answer acts only on the form that sent it.
  const openedForm = useRef(0);
  const opener = useRef<HTMLElement | null>(null);
  const saved = useRef(false);
  const switched = useRef(false);
  // The reversal whose dialog is open: it shows its own refusal, so the page does not repeat it.
  const shownReversal = useRef<NoticeSlot | undefined>(undefined);
  const [retries, setRetries] = useState(0);

  const fresh = read.result?.kind === 'ok' ? read.result.data : undefined;
  // An open form keeps the last figures it had when the connection drops; the panel itself shows none.
  const [kept, setKept] = useState(fresh);
  if (fresh !== undefined && fresh !== kept) setKept(fresh);

  // A change to the rental (cancel, handover, return) can change its money.
  const version = `${rental.status}.${String(rental.rowVersion)}`;
  const seen = useRef(version);
  const refresh = read.refresh;
  useEffect(() => {
    if (seen.current === version) return;
    seen.current = version;
    refresh();
  }, [version, refresh]);

  // By customer, not by rental: the same money can be entered from any of the customer's rentals or from the statement.
  const paymentScope = `payment.record:${rental.customerId ?? rental.id}`;
  const chargeScope = `charge.propose:${rental.id}`;
  const sendingPayment = open !== 'payment' && record.sendingFor(paymentScope) ? record.unansweredFor(paymentScope) : undefined;
  const sendingCharge = open !== 'charge' && propose.sendingFor(chargeScope) ? propose.unansweredFor(chargeScope) : undefined;
  const askedPayment = earlier?.type === 'payment' ? earlier.attempt : sendingPayment;
  const askedCharge = earlier?.type === 'charge' ? earlier.attempt : sendingCharge;
  // An open form handles its own answer. Any other answer is said here, also when the question was cancelled or the page was left while it was being sent.
  // With no answer the entry may still have been recorded, so the figures are read again (RF-043).
  useMoneyAnswer(askedPayment?.commandId, (outcome) => {
    if (askedPayment !== undefined) answered({ type: 'payment', attempt: askedPayment }, outcome);
  }, read.refresh);
  useMoneyAnswer(askedCharge?.commandId, (outcome) => {
    if (askedCharge !== undefined) answered({ type: 'charge', attempt: askedCharge }, outcome);
  }, read.refresh);

  if (read.result?.kind === 'forbidden') return null;

  const label = rentalLabel(rental.id);
  const heading = rental.customerName === null ? label : `${rental.customerName} · ${label}`;
  const offline = !connected || read.result?.kind === 'offline';
  const failed = read.result !== undefined && read.result.kind !== 'ok' && read.result.kind !== 'offline';
  // A form is not opened on figures that could not be read again.
  const unread = kept === undefined || failed ? 'rf.money.unread' : undefined;
  const notChargeable = chargeableStatuses.includes(rental.status) ? undefined : 'rf.charge.notAllowed';
  const entries = [
    { type: 'payment', action: record, scope: paymentScope },
    { type: 'charge', action: propose, scope: chargeScope },
  ] as const;
  const waiting = entries.flatMap((entry) => {
    if (entry.action.sendingFor(entry.scope)) return [{ type: entry.type, key: 'rf.money.stillSending' }];
    return entry.action.unansweredFor(entry.scope) === undefined ? [] : [{ type: entry.type, key: 'rf.money.checkList' }];
  });

  function say(slot: NoticeSlot, lines: readonly Notice[]): void {
    setNotices((current) => ({ ...current, [slot]: lines }));
  }

  function openingForm(): void {
    openedForm.current += 1;
    saved.current = false;
    switched.current = false;
  }

  function retry(): void {
    read.refresh();
    setRetries((value) => value + 1);
  }

  const returnFocus = (): HTMLElement | null => (saved.current ? noticeRef.current : opener.current);

  function close(): void {
    openedForm.current += 1;
    shownReversal.current = undefined;
    setOpen(undefined);
    setEarlier(undefined);
    setTarget(undefined);
    read.refresh();
  }

  function answered(sent: EarlierAttempt, outcome: Slice2Outcome): void {
    const refusal = failureOfMoney(outcome);
    if (outcome.kind === 'committed') say(sent.type, earlierNotices(sent, outcome.result ?? {}));
    else say(sent.type, refusal === undefined ? [] : [refusedEntry(sent.type, money(sent.attempt.payload.amount_paise), refusal, elsewhereOf(sent))]);
    // The question is moot once its attempt is answered. A form opened since then stays.
    if (earlier?.attempt.commandId !== sent.attempt.commandId) {
      read.refresh();
      return;
    }
    saved.current = outcome.kind === 'committed';
    close();
  }

  async function finish(slot: NoticeSlot, sent: Promise<MoneyOutcome | undefined>, noticesOf: (result: Readonly<Record<string, unknown>>) => readonly Notice[], late?: (outcome: MoneyOutcome) => Notice): Promise<void> {
    const form = openedForm.current;
    const outcome = await sent;
    if (outcome === undefined) return;
    if (outcome.kind === 'committed') {
      const closedReversal = form !== openedForm.current && late !== undefined;
      say(slot, closedReversal ? [late(outcome)] : noticesOf(outcome.result ?? {}));
      if (form !== openedForm.current) {
        read.refresh();
        return;
      }
      saved.current = true;
      close();
      return;
    }
    const closed = form !== openedForm.current;
    if (closed && late !== undefined && shownReversal.current !== slot) say(slot, [late(outcome)]);
    if (closed || outcome.kind === 'rejected' || outcome.kind === 'refused-repeat') read.refresh();
  }

  function paymentNotices(result: Readonly<Record<string, unknown>>): readonly string[] {
    const warnings = Array.isArray(result['warnings']) ? (result['warnings'] as unknown[]) : [];
    return ['rf.payment.saved', ...warnings.map((warning) => `rf.payment.warning.${String(warning)}`)];
  }

  function chargeNotices(result: Readonly<Record<string, unknown>>): readonly string[] {
    return [result['state'] === 'posted' ? 'rf.charge.billed' : 'rf.charge.proposed'];
  }

  function startPayment(button: HTMLElement): void {
    openingForm();
    opener.current = button;
    const attempt = record.unansweredFor(paymentScope);
    record.clear();
    setNotices({});
    if (attempt === undefined) {
      setOpen('payment');
      return;
    }
    read.refresh();
    setEarlier({ type: 'payment', attempt });
  }

  function startCharge(button: HTMLElement): void {
    openingForm();
    opener.current = button;
    const attempt = propose.unansweredFor(chargeScope);
    propose.clear();
    setNotices({});
    if (attempt === undefined) {
      setOpen('charge');
      return;
    }
    read.refresh();
    setEarlier({ type: 'charge', attempt });
  }

  // A payment is shared by all of the customer's rentals, so it may be for another one.
  function elsewhereOf(sent: EarlierAttempt): string | undefined {
    const rentalId = sent.attempt.payload.rental_id;
    if (rentalId === rental.id) return undefined;
    return rentalId === undefined ? t('rf.money.earlier.onAccount') : rentalLabel(rentalId);
  }

  function earlierNotices(chosen: EarlierAttempt, result: Readonly<Record<string, unknown>>): readonly Notice[] {
    if (chosen.type === 'charge') return chargeNotices(result);
    const elsewhere = elsewhereOf(chosen);
    const [first = 'rf.payment.saved', ...warnings] = paymentNotices(result);
    return [elsewhere === undefined ? first : { key: 'rf.money.earlier.savedOn', values: { rental: elsewhere } }, ...warnings];
  }

  // The answer, whenever it comes, is handled by useMoneyAnswer.
  function repeatEarlier(chosen: EarlierAttempt): void {
    if (chosen.type === 'payment') void record.repeat(paymentScope, chosen.attempt);
    else void propose.repeat(chargeScope, chosen.attempt);
  }

  function startNew(type: 'payment' | 'charge'): void {
    if (type === 'payment') {
      record.clear();
      record.startNew(paymentScope);
    } else {
      propose.clear();
      propose.startNew(chargeScope);
    }
    openingForm();
    switched.current = true;
    setEarlier(undefined);
    setOpen(type);
  }

  function submitReversal(chosen: ReverseTarget, input: ReverseInput): void {
    const note = input.note === undefined ? {} : { note: input.note };
    const done = (): readonly string[] => ['rf.reverse.saved'];
    const slot: NoticeSlot = `reversal:${chosen.id}`;
    const late = (outcome: MoneyOutcome): Notice => lateReversal(money(chosen.amountPaise), outcome);
    if (chosen.type === 'payment') {
      const payload = paymentReverseSchema.parse({ payment_id: chosen.id, reason_code: input.reason, ...note });
      void finish(slot, reversePayment.run(`payment.reverse:${chosen.id}`, payload), done, late);
      return;
    }
    const payload = chargeReverseSchema.parse({ charge_id: chosen.id, reason_code: input.reason, ...note });
    void finish(slot, reverseCharge.run(`charge.reverse:${chosen.id}`, payload), done, late);
  }

  const reversing = target?.type === 'charge' ? reverseCharge : reversePayment;
  const reverseScope = target === undefined ? '' : `${target.type}.reverse:${target.id}`;
  const asking = earlier?.type === 'charge' ? { action: propose, scope: chargeScope } : { action: record, scope: paymentScope };

  return (
    <section aria-labelledby="money-title" className="flex flex-col gap-4" data-money-panel="">
      <h2 id="money-title" className="text-title-section">
        {t('rf.rental.title')}
      </h2>
      {offline ? <p role="status" className="text-body">{t('rf.offline.unavailable')}</p> : null}
      {offline && connected ? <ErrorState variant="inline" onRetry={retry} /> : null}
      {!offline && read.loading ? <LoadingSkeleton shape="line" count={3} /> : null}
      {!offline && failed ? <ErrorState variant="inline" onRetry={retry} /> : null}
      {!offline && fresh !== undefined ? (
        <Ledger
          rental={rental}
          data={fresh}
          reverseChargeGate={abilities.reverseCharge ? reverseChargeGate : undefined}
          reversePaymentGate={abilities.reversePayment ? reversePaymentGate : undefined}
          onReverse={(chosen) => {
            openingForm();
            reverseCharge.clear();
            reversePayment.clear();
            setNotices({});
            shownReversal.current = `reversal:${chosen.id}`;
            setTarget(chosen);
          }}
          onReview={(chargeId) => {
            setNotices({});
            setReviewing(chargeId);
          }}
        />
      ) : null}
      <div className="flex flex-wrap items-start gap-2">
        {abilities.recordRentalPayment ? (
          <ActionButton
            label={t('rf.payment.title')}
            reasonKey={reasonOf(recordGate) ?? unread}
            onClick={startPayment}
          />
        ) : null}
        {abilities.proposeCharge ? (
          <ActionButton
            label={t('rf.charge.proposeSubmit')}
            reasonKey={notChargeable ?? reasonOf(proposeGate) ?? unread}
            onClick={startCharge}
          />
        ) : null}
      </div>
      {open === undefined && earlier === undefined
        ? waiting.map(({ type, key }) => (
            // With two lines, each has to say which entry it means.
            <p key={type} role="status" className="text-body">
              {t(waiting.length > 1 ? `${key}For` : key, { type })}
            </p>
          ))
        : null}
      <EntryNotices notices={notices} ref={noticeRef} />
      {abilities.draftRentalInvoice && rental.customerId !== null ? (
        <InvoiceSection customerId={rental.customerId} heading={heading} rentalScope={{ rental, money: kept, onStale: read.refresh, retries }} />
      ) : null}
      {reviewing === undefined ? null : (
        <ChargeReviewSheet
          chargeId={reviewing}
          noticeRef={noticeRef}
          onLateDecision={read.refresh}
          onClose={() => {
            setReviewing(undefined);
            read.refresh();
          }}
          onDecided={(noticeKey) => {
            say('charge', [noticeKey]);
          }}
        />
      )}
      {earlier === undefined ? null : (
        <EarlierAttemptDialog
          earlier={earlier}
          pending={asking.action.busy || asking.action.sendingFor(asking.scope)}
          failure={asking.action.failureFor(asking.scope)}
          onClose={close}
          onRepeat={() => { repeatEarlier(earlier); }}
          onNew={() => { startNew(earlier.type); }}
          returnFocus={() => (switched.current ? null : returnFocus())}
        />
      )}
      {open === 'payment' && kept !== undefined ? (
        <PaymentDialog
          rentalId={rental.id}
          heading={`${heading} · ${t('rf.rental.dueShort', { amount: money(kept.due_paise) })}`}
          duePaise={kept.due_paise}
          netPaise={kept.net_paise}
          pending={record.pendingFor(paymentScope)}
          failure={record.failureFor(paymentScope)}
          gateReasonKey={reasonOf(recordGate) ?? record.waitingKeyFor(paymentScope)}
          onOpenChange={(next) => { if (!next) close(); }}
          onSubmit={(payload) => { void finish('payment', record.run(paymentScope, payload), paymentNotices); }}
          returnFocus={returnFocus}
        />
      ) : null}
      {open === 'charge' && kept !== undefined ? (
        <ChargeDialog
          rental={rental}
          heading={heading}
          charges={kept.charges}
          pending={propose.pendingFor(chargeScope)}
          failure={propose.failureFor(chargeScope)}
          gateReasonKey={reasonOf(proposeGate) ?? propose.waitingKeyFor(chargeScope)}
          returnFocus={returnFocus}
          onOpenChange={(next) => { if (!next) close(); }}
          onSubmit={(payload) => { void finish('charge', propose.run(chargeScope, payload), chargeNotices); }}
        />
      ) : null}
      {target !== undefined && kept !== undefined ? (
        <ReverseDialog
          target={target}
          customerId={abilities.readLedger ? (rental.customerId ?? undefined) : undefined}
          rentalNetPaise={kept.net_paise}
          pending={reversing.pendingFor(reverseScope)}
          failure={reversing.failureFor(reverseScope)}
          waitingKey={reversing.waitingKeyFor(reverseScope)}
          offline={!connected}
          onOpenChange={(next) => { if (!next) close(); }}
          onSubmit={(input) => { submitReversal(target, input); }}
        />
      ) : null}
    </section>
  );
}
