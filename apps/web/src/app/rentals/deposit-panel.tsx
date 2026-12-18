import { formatPaise } from '@gearlivo/i18n';
import type { RentalDetail } from '@gearlivo/sdk';
import { usePendingDeposits, useRentalDeposit, useSlice2Abilities, useSlice2Commands } from '@gearlivo/sdk/react';
import { Button, DepositBalanceCard, ProposalCard, proposalRejectReasons, useT, useUi } from '@gearlivo/ui-web';
import { useState } from 'react';
import { useOrgDateText } from '../org-date.ts';
import { useOnlineGate } from '../use-command-gate.ts';
import { useRentalAction } from '../use-rental-action.ts';
import { lineBalanceOf, ProposeDeductionDialog, RecordDepositDialog, ReleaseDepositDialog } from './deposit-dialogs.tsx';
import type { LineBalance } from './deposit-dialogs.tsx';
import { SoloApprovalDialog } from './solo-approval-dialog.tsx';
import type { SoloApproval } from './solo-approval-dialog.tsx';

const notices = { approved: 'gp.deposit.approvedDone', rejected: 'gp.deposit.rejectedDone', recorded: 'gp.deposit.recorded', released: 'gp.deposit.releasedDone', proposed: 'gp.deposit.proposedDone' } as const;

type Open = 'record' | 'release' | 'propose' | undefined;

// GP-S11: the balance is the ledger's number, read online (RF-043). Every action is online-only: offline the buttons carry their reason and nothing is queued (CMD-005).
export function DepositPanel({ rental }: { readonly rental: RentalDetail }) {
  const t = useT();
  const { locale } = useUi();
  const dateText = useOrgDateText();
  const abilities = useSlice2Abilities();
  const cmds = useSlice2Commands();
  const balance = useRentalDeposit(rental.id);
  const pendingList = usePendingDeposits();
  const record = useRentalAction(cmds.deposit.record);
  const release = useRentalAction(cmds.deposit.release);
  const propose = useRentalAction(cmds.deposit.adjustPropose);
  const approve = useRentalAction(cmds.deposit.adjustApprove);
  const reject = useRentalAction(cmds.deposit.adjustReject);
  const recordGate = useOnlineGate(abilities.recordDeposit);
  const releaseGate = useOnlineGate(abilities.releaseDeposit);
  const proposeGate = useOnlineGate(abilities.proposeDepositAdjustment);
  const decideGate = useOnlineGate(abilities.approveDepositAdjustmentPossible || abilities.rejectDepositAdjustmentPossible);
  const [open, setOpen] = useState<Open>(undefined);
  const [notice, setNotice] = useState<string | undefined>(undefined);
  const [soloFor, setSoloFor] = useState<string | undefined>(undefined);

  const data = balance.result?.kind === 'ok' ? balance.result.data : undefined;
  const sum = (pick: (line: NonNullable<typeof data>['lines'][number]) => number): number => (data?.lines ?? []).reduce((total, line) => total + pick(line), 0);
  const lines: readonly LineBalance[] = rental.lines.map((line) => lineBalanceOf(line, data?.lines.find((entry) => entry.rental_line_id === line.id)?.remaining_paise ?? 0));
  const pendingPaise = sum((line) => line.pending_adjustment_paise);
  const expected = rental.lines.reduce((total, line) => total + (line.expectedDepositPaise ?? 0), 0);
  const items = pendingList.result?.kind === 'ok' ? pendingList.result.data.items.filter((item) => item.rental_id === rental.id) : [];
  const busy = record.pending || release.pending || propose.pending || approve.pending || reject.pending;

  function done(noticeKey: string): void {
    setNotice(t(noticeKey));
    setOpen(undefined);
    setSoloFor(undefined);
    balance.refresh();
    pendingList.refresh();
  }

  function offlineKey(): string | undefined {
    return balance.result?.kind === 'offline' ? 'cmd.disabled.needsConnection' : undefined;
  }

  const actions = (
    <>
      {abilities.recordDeposit ? (
        <Button variant="outline" aria-disabled={recordGate.allowed ? undefined : true} onClick={() => { if (recordGate.allowed) { record.clear(); setOpen('record'); } }}>
          {t('gp.deposit.record')}
        </Button>
      ) : null}
      {abilities.releaseDeposit ? (
        <Button variant="outline" aria-disabled={releaseGate.allowed ? undefined : true} onClick={() => { if (releaseGate.allowed) { release.clear(); setOpen('release'); } }}>
          {t('gp.deposit.release')}
        </Button>
      ) : null}
      {abilities.proposeDepositAdjustment ? (
        <Button variant="outline" aria-disabled={proposeGate.allowed ? undefined : true} onClick={() => { if (proposeGate.allowed) { propose.clear(); setOpen('propose'); } }}>
          {t('gp.deposit.propose')}
        </Button>
      ) : null}
    </>
  );
  const gateReason = [recordGate, releaseGate, proposeGate].find((gate) => !gate.allowed)?.reasonKey ?? offlineKey();

  const shell = (gate: { readonly reasonKey: string | undefined }, action: { readonly pending: boolean; readonly failure: Parameters<typeof RecordDepositDialog>[0]['failure'] }) => ({
    open: true,
    onOpenChange: (next: boolean) => { if (!next) setOpen(undefined); },
    pending: action.pending,
    failure: action.failure,
    gateReasonKey: gate.reasonKey,
    lines,
  });

  return (
    <section aria-label={t('gp.deposit.title')} className="flex flex-col gap-2" data-deposit-panel="">
      {balance.result?.kind === 'unavailable' ? (
        <p role="alert" className="text-body">
          {t('gp.deposit.unavailable')}{' '}
          <Button variant="outline" size="sm" onClick={balance.refresh}>
            {t('common.action.retry')}
          </Button>
        </p>
      ) : null}
      {balance.result?.kind === 'offline' ? <p role="status" className="text-body">{t('cmd.disabled.needsConnection')}</p> : null}
      <DepositBalanceCard
        showMoney
        heldPaise={sum((line) => line.held_paise)}
        adjustedPaise={sum((line) => line.adjusted_paise)}
        releasedPaise={sum((line) => line.released_paise)}
        remainingPaise={sum((line) => line.remaining_paise)}
        {...(pendingPaise > 0 ? { pendingAdjustmentPaise: pendingPaise } : {})}
        actions={actions}
        state={balance.loading ? 'loading' : 'ready'}
        onRetry={balance.refresh}
      />
      {gateReason === undefined ? null : <p className="text-caption text-muted-foreground">{t(gateReason)}</p>}
      {expected > 0 ? <p className="text-caption text-muted-foreground">{t('gp.deposit.expected', { amount: formatPaise(BigInt(expected), locale) })}</p> : null}
      {notice === undefined ? null : <p role="status" className="text-body">{notice}</p>}
      {items.map((item) => (
        <ProposalCard
          key={item.adjustment_id}
          title={t('gp.deposit.pendingTitle', { amount: item.amount_paise === undefined ? '' : formatPaise(BigInt(item.amount_paise), locale) })}
          proposedBy={t('gp.deposit.proposerUnknown')}
          proposedAt={dateText(item.since)}
          reasonCodes={proposalRejectReasons}
          canDecide={abilities.approveDepositAdjustmentPossible || abilities.rejectDepositAdjustmentPossible}
          isProposer={item.solo_eligible}
          offline={!decideGate.allowed && decideGate.reason === 'needs-connection'}
          pending={busy}
          onApprove={() => {
            if (item.solo_eligible) {
              approve.clear();
              setSoloFor(item.adjustment_id);
              return;
            }
            void approve.run({ adjustment_id: item.adjustment_id }).then((outcome) => {
              if (outcome.kind === 'committed') done(notices.approved);
            });
          }}
          onReject={(reasonCode) => {
            void reject.run({ adjustment_id: item.adjustment_id, reason_code: reasonCode }).then((outcome) => {
              if (outcome.kind === 'committed') done(notices.rejected);
            });
          }}
        >
          <p className="text-body">{t('gp.deposit.pendingBody', { date: dateText(item.since) })}</p>
          {approve.failure === undefined && reject.failure === undefined ? null : <p role="alert" className="text-caption text-danger-subtle-foreground">{t((approve.failure ?? reject.failure)?.copyKey ?? 'cmd.error.unknown')}</p>}
        </ProposalCard>
      ))}
      {open === 'record' ? (
        <RecordDepositDialog
          {...shell(recordGate, record)}
          onSubmit={(payload) => {
            void record.run({ rental_id: rental.id, ...payload }).then((outcome) => {
              if (outcome.kind === 'committed') done(notices.recorded);
            });
          }}
        />
      ) : null}
      {open === 'release' ? (
        <ReleaseDepositDialog
          {...shell(releaseGate, release)}
          onSubmit={(payload) => {
            void release.run(payload).then((outcome) => {
              if (outcome.kind === 'committed') done(notices.released);
            });
          }}
        />
      ) : null}
      {open === 'propose' ? (
        <ProposeDeductionDialog
          {...shell(proposeGate, propose)}
          onSubmit={(payload) => {
            void propose.run(payload).then((outcome) => {
              if (outcome.kind === 'committed') done(notices.proposed);
            });
          }}
        />
      ) : null}
      <SoloApprovalDialog
        open={soloFor !== undefined}
        onOpenChange={(next) => { if (!next) setSoloFor(undefined); }}
        title={t('gp.cancel.soloTitle')}
        body={t('gp.cancel.soloBody')}
        pending={approve.pending}
        failureKey={approve.failure?.copyKey}
        onSubmit={(approval: SoloApproval) => {
          if (soloFor === undefined) return;
          void approve.run({ adjustment_id: soloFor, soloApproval: approval }).then((outcome) => {
            if (outcome.kind === 'committed') done(notices.approved);
          });
        }}
      />
    </section>
  );
}
