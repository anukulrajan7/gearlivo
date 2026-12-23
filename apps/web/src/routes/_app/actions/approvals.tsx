import { depositAdjustApproveSchema, depositAdjustRejectSchema, depositRejectReasons } from '@gearlivo/contracts';
import { canDo } from '@gearlivo/sdk';
import type { ProposalItem } from '@gearlivo/sdk';
import { usePendingCharges, useProposals, useSlice2Abilities, useSyncStatus } from '@gearlivo/sdk/react';
import { Button, EmptyState, LoadingSkeleton, MoneyAmount, ProposalCard, ErrorState, useT } from '@gearlivo/ui-web';
import type { ProposalRejectReason } from '@gearlivo/ui-web';
import { Link, createFileRoute } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import { typeWord } from '../../../app/actions/labels.ts';
import { ForbiddenError } from '../../../app/errors.ts';
import { ChargeReviewSheet } from '../../../app/finance/charge-review-sheet.tsx';
import { PageHeader, useHomeCrumb } from '../../../app/page-header.tsx';
import { rentalLabel } from '../../../app/rentals/labels.ts';
import { useAction } from '../../../app/use-action.ts';

export const Route = createFileRoute('/_app/actions/approvals')({
  beforeLoad: ({ context }) => {
    // A scoped cell (approve, reject): the role could decide for some proposal; the server re-checks the scope (WSP-055).
    const role = context.sdk.session.store.getSnapshot().role;
    const could = canDo(role, 'deposit.adjust.approve', { satisfied: ['not_proposer_or_solo'] }) || canDo(role, 'deposit.adjust.reject', { satisfied: ['own_proposal'] });
    if (!could) throw new ForbiddenError();
  },
  loader: async ({ context }) => {
    await context.i18n.enterRoute(['sa', 'gp', 'cmd', 'rf']);
  },
  component: ApprovalsPage,
});

type Decision = 'approved' | 'rejected';

function DepositProposal({ item, onDecided }: { readonly item: Extract<ProposalItem, { kind: 'deposit_adjustment' }>; readonly onDecided: () => void }) {
  const t = useT();
  const abilities = useSlice2Abilities();
  const online = useSyncStatus().input.connected;
  const approve = useAction('deposit.adjust.approve');
  const reject = useAction('deposit.adjust.reject');
  const [decided, setDecided] = useState<Decision | undefined>(undefined);
  const failure = approve.failure ?? reject.failure;

  async function decide(kind: Decision, reason?: ProposalRejectReason): Promise<void> {
    const parsed = kind === 'approved' ? depositAdjustApproveSchema.safeParse({ adjustment_id: item.id }) : depositAdjustRejectSchema.safeParse({ adjustment_id: item.id, reason_code: reason });
    if (!parsed.success) return;
    const outcome = await (kind === 'approved' ? approve : reject).run(parsed.data);
    if (outcome.kind === 'committed') {
      setDecided(kind);
      onDecided();
    }
  }

  if (decided !== undefined) {
    return (
      <p role="status" className="rounded-md border border-border bg-card p-4 text-body">
        {t(decided === 'approved' ? 'sa.approvals.approved' : 'sa.approvals.rejected')}
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <ProposalCard
        title={t('sa.approvals.deposit')}
        proposedBy={t('sa.approvals.proposer')}
        reasonCodes={depositRejectReasons}
        canDecide={abilities.approveDepositAdjustmentPossible}
        offline={!online}
        pending={approve.saving || reject.saving}
        onApprove={() => void decide('approved')}
        onReject={(reason) => void decide('rejected', reason)}
      >
        {item.amountPaise === null ? null : (
          <p>
            {t('sa.approvals.depositAmount', { amount: '' })}
            <MoneyAmount paise={item.amountPaise} />
          </p>
        )}
      </ProposalCard>
      {failure === undefined ? null : (
        <p role="alert" className="text-caption text-danger-subtle-foreground">
          {t(failure.copyKey)}
        </p>
      )}
    </div>
  );
}

// SA-S04, GP-077, GP-079, RF-057, RF-061: what waits for the viewer's decision. A deposit deduction is decided here; a charge opens its review sheet (RF-S08); an action in `proposed` opens its detail (the four enabled types are auto-approved, so none waits today).
function ApprovalsPage() {
  const t = useT();
  const home = useHomeCrumb();
  const proposals = useProposals();
  const charges = usePendingCharges();
  const chargeItems = charges.result?.kind === 'ok' ? charges.result.data.items : [];
  const [reviewing, setReviewing] = useState<string | undefined>(undefined);
  const [notice, setNotice] = useState<string | undefined>(undefined);
  const noticeRef = useRef<HTMLParagraphElement>(null);
  const online = useSyncStatus().input.connected;
  const offline = !online || charges.result?.kind === 'offline' || proposals.deposits?.kind === 'offline';
  const depositsFailed = proposals.deposits !== undefined && proposals.deposits.kind !== 'ok';
  const chargesFailed = charges.result !== undefined && charges.result.kind !== 'ok' && charges.result.kind !== 'forbidden';
  const failed = !offline && (depositsFailed || chargesFailed);
  const count = proposals.items.length + chargeItems.length;

  function retry(): void {
    proposals.refresh();
    charges.refresh();
  }
  return (
    <>
      <PageHeader crumbs={[home, { label: t('sa.list.title'), to: '/actions' }, { label: t('sa.approvals.title') }]} title={t('sa.approvals.title')} />
      {notice === undefined ? null : <p ref={noticeRef} role="status" tabIndex={-1} className="text-body">{t(notice)}</p>}
      {offline ? <p role="status" className="text-body">{t('rf.offline.unavailable')}</p> : null}
      {proposals.loading || charges.loading ? (
        <LoadingSkeleton shape="card" count={2} />
      ) : null}
      {failed ? (
        <ErrorState>
          <ErrorState.Body>{t('sa.approvals.unavailable')}</ErrorState.Body>
          <ErrorState.Action>
            <Button onClick={retry}>{t('shl.error.retry')}</Button>
          </ErrorState.Action>
        </ErrorState>
      ) : null}
      {!proposals.loading && !charges.loading && !failed && !offline && count === 0 ? (
        <EmptyState variant="all-clear">
          <EmptyState.Body>{t('sa.approvals.empty')}</EmptyState.Body>
        </EmptyState>
      ) : null}
      {count === 0 ? null : (
        <section aria-labelledby="waiting-title" className="flex max-w-read flex-col gap-4">
          <h2 id="waiting-title" className="text-title-section">
            {t('sa.approvals.waiting')}
          </h2>
        <ul className="flex flex-col gap-4">
          {proposals.items.map((item) => (
            <li key={`${item.kind}-${item.id}`}>
              {item.kind === 'deposit_adjustment' ? (
                <DepositProposal item={item} onDecided={proposals.refresh} />
              ) : (
                <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-card p-4">
                  <span>{typeWord(t, item.actionType)}</span>
                  <Link to="/actions/$actionId" params={{ actionId: item.id }} className="text-link underline">
                    {t('sa.approvals.open')}
                  </Link>
                </div>
              )}
            </li>
          ))}
          {chargeItems.map((item) => (
            <li key={item.charge_id} className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-card p-4">
              <span>{`${t('rf.charge.kind', { kind: item.kind })} · ${rentalLabel(item.rental_id)}`}</span>
              {item.amount_paise === undefined ? null : <MoneyAmount paise={item.amount_paise} />}
              {item.solo_eligible ? <span className="text-caption text-muted-foreground">{t('rf.review.solo')}</span> : null}
              <Button
                variant="outline"
                size="sm"
                aria-label={t('rf.review.openFor', { what: `${t('rf.charge.kind', { kind: item.kind })} · ${rentalLabel(item.rental_id)}` })}
                onClick={() => {
                  setNotice(undefined);
                  setReviewing(item.charge_id);
                }}
              >
                {t('rf.review.open')}
              </Button>
            </li>
          ))}
        </ul>
        </section>
      )}
      {reviewing === undefined ? null : (
        <ChargeReviewSheet
          chargeId={reviewing}
          noticeRef={noticeRef}
          onLateDecision={charges.refresh}
          onClose={() => {
            setReviewing(undefined);
            charges.refresh();
          }}
          onDecided={setNotice}
        />
      )}
    </>
  );
}
