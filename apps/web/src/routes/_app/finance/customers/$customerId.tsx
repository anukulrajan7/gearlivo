import type { PaymentRecord } from '@gearlivo/contracts';
import { chargeReverseSchema, paymentReverseSchema } from '@gearlivo/contracts';
import { useCustomer, useCustomerBalance, useMoneyAbilities, useMoneyCommands, useSdk, useSyncStatus } from '@gearlivo/sdk/react';
import { Button, DisabledReason, ErrorState, LoadingSkeleton, useT, useUi } from '@gearlivo/ui-web';
import { createFileRoute } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import { BalanceTiles } from '../../../../app/finance/balance-tiles.tsx';
import { EntryNotices } from '../../../../app/finance/entry-notices.tsx';
import { InvoiceSection } from '../../../../app/finance/invoice-section.tsx';
import { lateReversal, refusedEntry } from '../../../../app/finance/late-answer.ts';
import type { Notice, NoticeSlot, Notices } from '../../../../app/finance/late-answer.ts';
import { isStatementRange, statementSearchSchema } from '../../../../app/finance/search.ts';
import { StatementEntries } from '../../../../app/finance/statement-entries.tsx';
import { requireCan } from '../../../../app/guards.ts';
import { NotAvailable } from '../../../../app/not-available.tsx';
import { addDays, isoDayIn } from '../../../../app/org-date.ts';
import { PageHeader, useHomeCrumb } from '../../../../app/page-header.tsx';
import { TextField } from '../../../../app/rentals/deposit-dialogs.tsx';
import { EarlierAttemptDialog } from '../../../../app/rentals/earlier-attempt-dialog.tsx';
import { useMoneyText } from '../../../../app/rentals/money-text.ts';
import { PaymentDialog } from '../../../../app/rentals/payment-dialog.tsx';
import { ReverseDialog } from '../../../../app/rentals/reverse-dialog.tsx';
import type { ReverseInput, ReverseTarget } from '../../../../app/rentals/reverse-dialog.tsx';
import { useOnlineGate } from '../../../../app/use-command-gate.ts';
import type { CommandGate } from '../../../../app/use-command-gate.ts';
import { failureOfMoney, useMoneyAction, useMoneyAnswer } from '../../../../app/use-money-action.ts';
import type { MoneyAttempt, MoneyOutcome } from '../../../../app/use-money-action.ts';

export const Route = createFileRoute('/_app/finance/customers/$customerId')({
  validateSearch: statementSearchSchema,
  beforeLoad: ({ context }) => {
    requireCan(context, 'finance.read');
  },
  loader: async ({ context }) => {
    await context.i18n.enterRoute(['cmd', 'rf']);
  },
  component: StatementPage,
});

const defaultRangeDays = 90;

// RF-054: offline is named with the shared offline copy; other gate reasons keep their own.
function reasonOf(gate: CommandGate): string | undefined {
  return gate.reason === 'needs-connection' ? 'common.offline.needsConnection' : gate.reasonKey;
}

// RF-S04 with RF-S05 and RF-S06. Figures are read online and never cached (RF-043); every command is online-only (RF-054).
function StatementPage() {
  const { customerId } = Route.useParams();
  return <Statement key={customerId} customerId={customerId} />;
}

function Statement({ customerId }: { readonly customerId: string }) {
  const t = useT();
  const money = useMoneyText();
  const home = useHomeCrumb();
  const navigate = Route.useNavigate();
  const search = Route.useSearch();
  const { orgTimeZone } = useUi();
  const { now } = useSdk();
  const customer = useCustomer(customerId);
  const abilities = useMoneyAbilities();
  const commands = useMoneyCommands();
  const connected = useSyncStatus().input.connected;
  const balance = useCustomerBalance(customerId);
  const record = useMoneyAction(commands.payment.record);
  const reversePayment = useMoneyAction(commands.payment.reverse);
  const reverseCharge = useMoneyAction(commands.charge.reverse);
  const recordGate = useOnlineGate(abilities.recordCustomerPayment);
  const reversePaymentGate = useOnlineGate(abilities.reversePayment);
  const reverseChargeGate = useOnlineGate(abilities.reverseCharge);
  const [paying, setPaying] = useState(false);
  const [earlier, setEarlier] = useState<MoneyAttempt<PaymentRecord> | undefined>(undefined);
  const [target, setTarget] = useState<ReverseTarget | undefined>(undefined);
  const [notices, setNotices] = useState<Notices>({});
  const [version, setVersion] = useState(0);
  const [serverName, setServerName] = useState<string | undefined>(undefined);
  // Counts the forms opened and closed on this page: an answer acts only on the form that sent it.
  const openedForm = useRef(0);
  const opener = useRef<HTMLElement | null>(null);
  const saved = useRef(false);
  const noticeRef = useRef<HTMLDivElement>(null);
  const switched = useRef(false);
  // The reversal whose dialog is open: it shows its own refusal, so the page does not repeat it.
  const shownReversal = useRef<NoticeSlot | undefined>(undefined);

  const fresh = balance.result?.kind === 'ok' ? balance.result.data : undefined;
  // An open form keeps the last figures it had when the connection drops; the page itself shows none.
  const [kept, setKept] = useState(fresh);
  if (fresh !== undefined && fresh !== kept) setKept(fresh);

  // Shared with the rental's money panel, so an unanswered payment entered there is asked about here too.
  const paymentScope = `payment.record:${customerId}`;
  const sending = record.sendingFor(paymentScope);
  const unanswered = record.unansweredFor(paymentScope);
  // An open form handles its own answer. Any other answer is said here, also when the question was cancelled or the page was left while it was being sent.
  useMoneyAnswer(earlier?.commandId ?? (sending && !paying ? unanswered?.commandId : undefined), (outcome) => {
    const refusal = failureOfMoney(outcome);
    const amountPaise = (earlier ?? unanswered)?.payload.amount_paise;
    if (outcome.kind === 'committed') say('payment', paymentNotices(outcome.result ?? {}));
    else say('payment', refusal === undefined || amountPaise === undefined ? [] : [refusedEntry('payment', money(amountPaise), refusal)]);
    // The question is moot once its attempt is answered. A form opened since then stays.
    if (earlier === undefined) {
      reread();
      return;
    }
    saved.current = outcome.kind === 'committed';
    close();
    // With no answer the payment may still have been recorded, so the figures are read again (RF-043).
  }, reread);

  if (balance.result?.kind === 'forbidden') return <NotAvailable variant="403" />;
  // RF-043: only the server says a customer does not exist; this device may not have synced it yet.
  if (balance.result?.kind === 'missing') return <NotAvailable variant="404" />;

  const name = customer.data?.legalName ?? serverName;
  const today = isoDayIn(now(), orgTimeZone);
  const from = search.from ?? addDays(today, 1 - defaultRangeDays);
  const to = search.to ?? today;
  const rangeError = isStatementRange(from, to) ? undefined : 'rf.statement.rangeInvalid';
  const offline = !connected || balance.result?.kind === 'offline';
  const failed = balance.result !== undefined && balance.result.kind !== 'ok' && balance.result.kind !== 'offline';
  const reversing = target?.type === 'charge' ? reverseCharge : reversePayment;
  const reverseScope = target === undefined ? '' : `${target.type}.reverse:${target.id}`;

  function setRange(change: { readonly from?: string; readonly to?: string }): void {
    void navigate({ search: (previous) => ({ ...previous, ...change }), replace: true });
  }

  function reread(): void {
    balance.refresh();
    setVersion((value) => value + 1);
  }

  function say(slot: NoticeSlot, lines: readonly Notice[]): void {
    setNotices((current) => ({ ...current, [slot]: lines }));
  }

  function openingForm(): void {
    openedForm.current += 1;
    saved.current = false;
    switched.current = false;
  }

  const returnFocus = (): HTMLElement | null => (saved.current ? noticeRef.current : opener.current);

  function close(): void {
    openedForm.current += 1;
    shownReversal.current = undefined;
    setPaying(false);
    setEarlier(undefined);
    setTarget(undefined);
    reread();
  }

  async function finish(slot: NoticeSlot, sent: Promise<MoneyOutcome | undefined>, noticesOf: (result: Readonly<Record<string, unknown>>) => readonly string[], late?: (outcome: MoneyOutcome) => Notice): Promise<void> {
    const form = openedForm.current;
    const outcome = await sent;
    if (outcome === undefined) return;
    if (outcome.kind === 'committed') {
      const closedReversal = form !== openedForm.current && late !== undefined;
      say(slot, closedReversal ? [late(outcome)] : noticesOf(outcome.result ?? {}));
      if (form !== openedForm.current) {
        reread();
        return;
      }
      saved.current = true;
      close();
      return;
    }
    const closed = form !== openedForm.current;
    if (closed && late !== undefined && shownReversal.current !== slot) say(slot, [late(outcome)]);
    if (closed || outcome.kind === 'rejected' || outcome.kind === 'refused-repeat') reread();
  }

  function paymentNotices(result: Readonly<Record<string, unknown>>): readonly string[] {
    const warnings = Array.isArray(result['warnings']) ? (result['warnings'] as unknown[]) : [];
    return ['rf.payment.saved', ...warnings.map((warning) => `rf.payment.warning.${String(warning)}`)];
  }

  function startPayment(button: HTMLElement): void {
    openingForm();
    opener.current = button;
    const attempt = record.unansweredFor(paymentScope);
    record.clear();
    setNotices({});
    if (attempt === undefined) {
      setPaying(true);
      return;
    }
    reread();
    setEarlier(attempt);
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

  const recordReason = reasonOf(recordGate) ?? (kept === undefined || failed ? 'rf.money.unread' : undefined);
  const title = name ?? t('rf.statement.title');

  return (
    <>
      <PageHeader crumbs={[home, { label: t('shl.nav.finance'), to: '/finance' }, { label: title }]} title={title} />
      {abilities.recordCustomerPayment ? (
        <div>
          <DisabledReason variant="inline" disabled={recordReason !== undefined}>
            <DisabledReason.Target>
              <Button onClick={(event) => { startPayment(event.currentTarget); }}>
                {t('rf.payment.title')}
              </Button>
            </DisabledReason.Target>
            <DisabledReason.Text>{recordReason === undefined ? '' : t(recordReason)}</DisabledReason.Text>
          </DisabledReason>
        </div>
      ) : null}
      {unanswered !== undefined && !paying && earlier === undefined ? <p role="status" className="text-body">{t(sending ? 'rf.money.stillSending' : 'rf.money.checkList')}</p> : null}
      <EntryNotices notices={notices} ref={noticeRef} />
      {offline ? <p role="status" className="text-body">{t('rf.offline.unavailable')}</p> : null}
      {offline && connected ? <ErrorState variant="inline" onRetry={reread} /> : null}
      {!offline && balance.loading ? <LoadingSkeleton shape="line" count={3} /> : null}
      {!offline && failed ? <ErrorState variant="inline" onRetry={reread} /> : null}
      {!offline && fresh !== undefined ? (
        <>
          <BalanceTiles balance={fresh} />
          <div className="flex flex-wrap items-start gap-4">
            <TextField id="statement-from" type="date" label={t('rf.statement.from')} value={from} errorKey={rangeError} onChange={(next) => { setRange({ from: next }); }} />
            <TextField id="statement-to" type="date" label={t('rf.statement.to')} value={to} errorKey={undefined} onChange={(next) => { setRange({ to: next }); }} />
          </div>
          {rangeError !== undefined ? null : (
            <StatementEntries
              customerId={customerId}
              range={{ from, to }}
              version={version}
              onCustomerName={setServerName}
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
            />
          )}
        </>
      ) : null}
      {abilities.draftCustomerInvoice ? <InvoiceSection customerId={customerId} heading={title} /> : null}
      {earlier === undefined ? null : (
        <EarlierAttemptDialog
          earlier={{ type: 'payment', attempt: earlier }}
          pending={record.busy || record.sendingFor(paymentScope)}
          failure={record.failureFor(paymentScope)}
          onClose={close}
          returnFocus={() => (switched.current ? null : returnFocus())}
          onRepeat={() => { void record.repeat(paymentScope, earlier); }}
          onNew={() => {
            record.clear();
            record.startNew(paymentScope);
            openingForm();
            switched.current = true;
            setEarlier(undefined);
            setPaying(true);
          }}
        />
      )}
      {paying && kept !== undefined ? (
        <PaymentDialog
          customerId={customerId}
          heading={`${title} · ${t('rf.rental.dueShort', { amount: money(kept.due_paise) })}`}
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
      {target !== undefined && kept !== undefined ? (
        <ReverseDialog
          target={target}
          customerId={customerId}
          customerNetPaise={kept.net_paise}
          pending={reversing.pendingFor(reverseScope)}
          failure={reversing.failureFor(reverseScope)}
          waitingKey={reversing.waitingKeyFor(reverseScope)}
          offline={!connected}
          onOpenChange={(next) => { if (!next) close(); }}
          onSubmit={(input) => { submitReversal(target, input); }}
        />
      ) : null}
    </>
  );
}
