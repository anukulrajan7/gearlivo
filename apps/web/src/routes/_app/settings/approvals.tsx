import { approvalPolicyQuery, ownerCountQuery, selectApprovalPolicy, selectOwnerCount } from '@gearlivo/sdk';
import { useQuery } from '@gearlivo/sdk/react';
import { LoadingSkeleton, useT } from '@gearlivo/ui-web';
import { createFileRoute } from '@tanstack/react-router';
import { ApprovalsForm } from '../../../app/approvals-form.tsx';
import { useOrgDateText } from '../../../app/org-date.ts';
import { Freshness } from '../../../app/freshness.tsx';
import { requireCan } from '../../../app/guards.ts';
import { PageHeader, useHomeCrumb } from '../../../app/page-header.tsx';

export const Route = createFileRoute('/_app/settings/approvals')({
  beforeLoad: ({ context }) => {
    // WSP-S10 is owner only.
    requireCan(context, 'approvalPolicy.manage');
  },
  component: ApprovalsPage,
});

function ApprovalsPage() {
  const t = useT();
  const home = useHomeCrumb();
  const dateText = useOrgDateText();
  const policy = useQuery(approvalPolicyQuery(), selectApprovalPolicy);
  const owners = useQuery(ownerCountQuery(), selectOwnerCount);
  const current = policy.data;

  return (
    <>
      <PageHeader crumbs={[home, { label: t('shl.nav.settings') }, { label: t('wsp.approvals.title') }]} title={t('wsp.approvals.title')} />
      <Freshness />
      {current === undefined ? (
        <>
          <LoadingSkeleton shape="line" count={3} />
          {policy.loading ? null : (
            <p role="status" className="text-body text-muted-foreground">
              {t('wsp.approvals.loadFailed')}
            </p>
          )}
        </>
      ) : (
        <>
          <p className="text-body text-muted-foreground">{t('wsp.approvals.intro')}</p>
          {current.changedAt === null ? null : (
            <p className="text-caption text-muted-foreground" data-policy-version="">
              {current.changedBy === null
                ? t('wsp.approvals.versionAnon', { n: current.version, date: dateText(current.changedAt) })
                : t('wsp.approvals.version', { n: current.version, name: current.changedBy, date: dateText(current.changedAt) })}
            </p>
          )}
          <ApprovalsForm policy={current} ownerCount={owners.data} />
        </>
      )}
    </>
  );
}
