import { proposalIdOf } from '@gearlivo/sdk';
import type { RentalDetail } from '@gearlivo/sdk';
import { useCan, useContractUrl, useRental, useRentalCancellation, useRentalDue, useSlice2Abilities, useSlice2Commands, useSyncStatus } from '@gearlivo/sdk/react';
import { Button, ConfirmDangerous, ContractDownloadButton, DisabledReason, EmptyState, LoadingSkeleton, RentalHeader, RentalLineTable, useT } from '@gearlivo/ui-web';
import type { RentalLine as TableLine } from '@gearlivo/ui-web';
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { Freshness } from '../freshness.tsx';
import { PageCrumbs, PageHeader, useHomeCrumb } from '../page-header.tsx';
import { useOnlineGate } from '../use-command-gate.ts';
import { useRentalAction } from '../use-rental-action.ts';
import { DepositPanel } from './deposit-panel.tsx';
import { isRateBasis, rentalLabel } from './labels.ts';
import { MoneyPanel } from './money-panel.tsx';
import { SoloApprovalDialog } from './solo-approval-dialog.tsx';
import type { SoloApproval } from './solo-approval-dialog.tsx';

// The replica can lag the command that just committed (CMD-014): the row gets a moment to arrive before the screen says it is missing.
function useArrivalGrace(waiting: boolean, ms: number): boolean {
  const [over, setOver] = useState(false);
  useEffect(() => {
    if (!waiting) return undefined;
    const timer = setTimeout(() => {
      setOver(true);
    }, ms);
    return () => {
      clearTimeout(timer);
    };
  }, [waiting, ms]);
  return over;
}

function ContractSection({ rental }: { readonly rental: RentalDetail }) {
  const t = useT();
  const contract = useContractUrl(rental.id);
  const status = useSyncStatus();
  const data = contract.result?.kind === 'ok' ? contract.result.data : undefined;
  return (
    <div className="flex flex-col gap-2" data-contract="">
      <ContractDownloadButton
        status={data === undefined ? (contract.result?.kind === 'missing' ? 'rendering' : 'notRendered') : 'ready'}
        onRender={contract.refresh}
        offline={!status.input.connected}
        canRender={false}
        failed={contract.result?.kind === 'unavailable'}
        {...(data === undefined ? {} : { href: data.url })}
      />
      {data === undefined ? (contract.result?.kind === 'missing' ? <p className="text-caption text-muted-foreground">{t('gp.contract.preparing')}</p> : null) : <p className="text-caption text-muted-foreground">{t('gp.contract.terms', { version: data.terms_version })}</p>}
    </div>
  );
}

function CancelSection({ rental }: { readonly rental: RentalDetail }) {
  const t = useT();
  const abilities = useSlice2Abilities();
  const cmds = useSlice2Commands();
  const cancel = useRentalAction(cmds.rental.cancel);
  const approve = useRentalAction(cmds.rental.cancelApprove);
  const gate = useOnlineGate(abilities.cancelRental);
  const [confirming, setConfirming] = useState(false);
  const [startedProposalId, setProposalId] = useState<string | undefined>(undefined);
  const waiting = useRentalCancellation(rental.id);
  const serverProposalId = waiting.result?.kind === 'ok' ? (waiting.result.data.pending_proposal_id ?? undefined) : undefined;
  const proposalId = startedProposalId ?? serverProposalId;
  const [soloOpen, setSoloOpen] = useState(false);
  const [saved, setSaved] = useState(false);

  const dispatched = rental.lines.some((line) => line.dispatchedAt !== null || line.status === 'out');
  const cancellable = rental.status === 'draft' || rental.status === 'reserved';
  const reasonKey = !cancellable ? 'gp.detail.cancelNotAllowed' : dispatched ? 'gp.cancel.dispatched' : gate.reasonKey;
  const awaiting = proposalId !== undefined && !saved;

  async function confirmCancel(): Promise<void> {
    setConfirming(false);
    const outcome = await cancel.run({ rental_id: rental.id });
    if (outcome.kind === 'committed') setSaved(true);
    if (outcome.kind === 'rejected' && outcome.problem.code === 'APPROVAL_REQUIRED') setProposalId(proposalIdOf(outcome.problem));
  }

  async function approveCancel(approval: SoloApproval | undefined): Promise<void> {
    if (proposalId === undefined) return;
    const outcome = await approve.run({ proposal_id: proposalId, ...(approval === undefined ? {} : { soloApproval: approval }) });
    if (outcome.kind === 'committed') {
      setSaved(true);
      setSoloOpen(false);
      setProposalId(undefined);
      waiting.refresh();
      return;
    }
    if (outcome.kind === 'rejected' && outcome.problem.code === 'FORBIDDEN' && outcome.problem.extensions?.['solo_eligible'] === true) setSoloOpen(true);
  }

  if (!abilities.cancelRental && !abilities.approveCancellationPossible) return null;
  const approvalNoticeShown = awaiting || (cancel.failure?.problem?.code === 'APPROVAL_REQUIRED');
  return (
    <div className="flex flex-col gap-2" data-cancel="">
      {abilities.cancelRental ? (
        <DisabledReason variant="inline" disabled={reasonKey !== undefined}>
          <DisabledReason.Target>
            <Button variant="outline" onClick={() => { if (reasonKey === undefined) setConfirming(true); }}>
              {t('gp.detail.cancel')}
            </Button>
          </DisabledReason.Target>
          <DisabledReason.Text>{reasonKey === undefined ? '' : t(reasonKey)}</DisabledReason.Text>
        </DisabledReason>
      ) : null}
      {saved ? <p role="status" className="text-body">{t('gp.cancel.saved')}</p> : null}
      {approvalNoticeShown ? (
        <div role="status" className="flex flex-col gap-2 rounded-md border border-border p-2">
          <p className="text-body">{t('gp.cancel.approvalRequired')}</p>
          <p className="text-label">{t('gp.cancel.pending')}</p>
          {proposalId !== undefined && abilities.approveCancellationPossible ? (
            <Button
              disabled={approve.pending}
              onClick={() => {
                void approveCancel(undefined);
              }}
            >
              {t('gp.cancel.approve')}
            </Button>
          ) : null}
        </div>
      ) : null}
      {cancel.failure !== undefined && cancel.failure.problem?.code !== 'APPROVAL_REQUIRED' ? <p role="alert" className="text-caption text-danger-subtle-foreground">{t(cancel.failure.copyKey)}</p> : null}
      {approve.failure !== undefined && !soloOpen ? <p role="alert" className="text-caption text-danger-subtle-foreground">{t(approve.failure.copyKey)}</p> : null}
      <ConfirmDangerous open={confirming} onOpenChange={setConfirming} needsConnection={!gate.allowed && gate.reason === 'needs-connection'} onConfirm={() => { void confirmCancel(); }}>
        <ConfirmDangerous.Title>{t('gp.detail.cancelTitle')}</ConfirmDangerous.Title>
        <ConfirmDangerous.Consequence>{t('gp.detail.cancelBody')}</ConfirmDangerous.Consequence>
        <ConfirmDangerous.Cancel>{t('gp.detail.cancelKeep')}</ConfirmDangerous.Cancel>
        <ConfirmDangerous.Confirm>{t('gp.detail.cancelConfirm')}</ConfirmDangerous.Confirm>
      </ConfirmDangerous>
      <SoloApprovalDialog
        open={soloOpen}
        onOpenChange={setSoloOpen}
        title={t('gp.cancel.soloTitle')}
        body={t('gp.cancel.soloBody')}
        pending={approve.pending}
        failureKey={approve.failure?.problem?.code === 'FORBIDDEN' ? undefined : approve.failure?.copyKey}
        onSubmit={(approval) => {
          void approveCancel(approval);
        }}
      />
    </div>
  );
}

// GP-S05, GP-S11, RF-S09: header, lines, contract, cancel, the money panel and the deposit panel. Money is decided by finance.read at rental level; the warehouse sees none of it (GP-051, CUR-029).
export function RentalDetailView({ rentalId }: { readonly rentalId: string }) {
  const t = useT();
  const home = useHomeCrumb();
  const abilities = useSlice2Abilities();
  const showMoney = useCan('finance.read', { satisfied: ['rental_level_amounts'] });
  const rental = useRental(rentalId);
  const due = useRentalDue();
  const missing = rental.data === undefined && !rental.loading;
  const grace = useArrivalGrace(missing, 4_000);
  const data = rental.data;
  const crumbs = [home, { label: t('gp.list.title'), to: '/rentals' as const }, { label: rentalLabel(rentalId) }];

  if (data === undefined) {
    return (
      <>
        <PageHeader crumbs={crumbs} title={rentalLabel(rentalId)} />
        {missing && grace ? (
          <EmptyState>
            <EmptyState.Title>{t('gp.detail.notFound')}</EmptyState.Title>
            <EmptyState.Body>{t('gp.detail.notFoundBody')}</EmptyState.Body>
            <EmptyState.Action>
              <Button asChild variant="outline">
                <Link to="/rentals">{t('gp.list.title')}</Link>
              </Button>
            </EmptyState.Action>
          </EmptyState>
        ) : (
          <LoadingSkeleton shape="line" count={3} />
        )}
      </>
    );
  }

  const overdue = new Map(due.data.overdue.map((line) => [line.id, line.daysLeft]));
  const lines: readonly TableLine[] = data.lines.map((line) => {
    const daysLeft = overdue.get(line.id);
    return {
      id: line.id,
      unit: line.businessId ?? line.assetId,
      serial: line.serial ?? '',
      status: line.status,
      ...(line.status === 'out' ? { due: daysLeft === undefined ? { kind: 'onTime' as const, date: line.endOn } : { kind: 'overdue' as const, date: line.endOn, daysLate: Math.abs(daysLeft) } } : {}),
    };
  });
  const recipients = [...new Set(data.lines.map((line) => line.recipientName).filter((name): name is string => name !== null))];

  return (
    <>
      <PageCrumbs crumbs={crumbs} />
      <Freshness />
      <RentalHeader
        rentalId={rentalLabel(rentalId)}
        customerName={data.customerName ?? ''}
        start={data.startOn}
        end={data.endOn}
        basis={isRateBasis(data.rateBasis) ? data.rateBasis : 'daily'}
        unitCount={data.lineCount}
        status={data.status}
        showMoney={false}
        actions={abilities.readContract && data.status !== 'draft' ? <ContractSection rental={data} /> : undefined}
      />
      {recipients.length === 0 ? null : (
        <p className="text-body">
          {t('gp.detail.recipient')}: {recipients.join(', ')}
        </p>
      )}
      <RentalLineTable lines={lines} state={rental.loading ? 'loading' : 'ready'} />
      <CancelSection rental={data} />
      {showMoney && data.status !== 'draft' ? <MoneyPanel key={data.id} rental={data} /> : null}
      {showMoney && data.status !== 'draft' ? <DepositPanel rental={data} /> : null}
    </>
  );
}
