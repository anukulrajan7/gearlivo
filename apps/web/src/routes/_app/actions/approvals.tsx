import { depositAdjustApproveSchema, depositAdjustRejectSchema, depositRejectReasons } from '@gearlivo/contracts';
import { canDo } from '@gearlivo/sdk';
import type { ProposalItem } from '@gearlivo/sdk';
import { useProposals, useSlice2Abilities, useSyncStatus } from '@gearlivo/sdk/react';
import { Button, EmptyState, LoadingSkeleton, MoneyAmount, ProposalCard, ErrorState, useT } from '@gearlivo/ui-web';
import type { ProposalRejectReason } from '@gearlivo/ui-web';
import { Link, createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { typeWord } from '../../../app/actions/labels.ts';
import { ForbiddenError } from '../../../app/errors.ts';
import { PageHeader, useHomeCrumb } from '../../../app/page-header.tsx';
import { useAction } from '../../../app/use-action.ts';

export const Route = createFileRoute('/_app/actions/approvals')({
  beforeLoad: ({ context }) => {
    // A scoped cell (approve, reject): the role could decide for some proposal; the server re-checks the scope (WSP-055).
    const role = context.sdk.session.store.getSnapshot().role;
    const could = canDo(role, 'deposit.adjust.approve', { satisfied: ['not_proposer_or_solo'] }) || canDo(role, 'deposit.adjust.reject', { satisfied: ['own_proposal'] });
    if (!could) throw new ForbiddenError();
  },
  loader: async ({ context }) => {
    await context.i18n.enterRoute(['sa', 'gp', 'cmd']);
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

// SA-S04, GP-077, GP-079: what waits for the viewer's decision. A deposit deduction is decided here; an action in `proposed` opens its detail (the four enabled types are auto-approved, so none waits today).
function ApprovalsPage() {
  const t = useT();
  const home = useHomeCrumb();
  const proposals = useProposals();
  const failed = proposals.deposits !== undefined && proposals.deposits.kind !== 'ok' && proposals.deposits.kind !== 'offline';
  return (
    <>
      <PageHeader crumbs={[home, { label: t('sa.list.title'), to: '/actions' }, { label: t('sa.approvals.title') }]} title={t('sa.approvals.title')} />
      {proposals.loading ? (
        <LoadingSkeleton shape="card" count={2} />
      ) : failed ? (
        <ErrorState>
          <ErrorState.Body>{t('sa.approvals.unavailable')}</ErrorState.Body>
          <ErrorState.Action>
            <Button onClick={proposals.refresh}>{t('shl.error.retry')}</Button>
          </ErrorState.Action>
        </ErrorState>
      ) : proposals.items.length === 0 ? (
        <EmptyState variant="all-clear">
          <EmptyState.Body>{t('sa.approvals.empty')}</EmptyState.Body>
        </EmptyState>
      ) : (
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
        </ul>
        </section>
      )}
    </>
  );
}
