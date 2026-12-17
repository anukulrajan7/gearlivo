import { selectTeamAccess } from '@gearlivo/sdk';
import { EmptyState, useT } from '@gearlivo/ui-web';
import { createFileRoute } from '@tanstack/react-router';
import { ForbiddenError } from '../../../../app/errors.ts';
import { PageHeader, useHomeCrumb } from '../../../../app/page-header.tsx';

export const Route = createFileRoute('/_app/settings/team/')({
  beforeLoad: ({ context }) => {
    // WSP-036: owner manages, operations reads, warehouse and technician see nothing.
    if (selectTeamAccess(context.sdk.session.store.getSnapshot().role) === 'none') throw new ForbiddenError();
  },
  component: TeamPage,
});

// The next task fills this with the members table (WSP-S06).
function TeamPage() {
  const t = useT();
  const home = useHomeCrumb();
  return (
    <>
      <PageHeader crumbs={[home, { label: t('shl.nav.settings') }, { label: t('wsp.team.title') }]} title={t('wsp.team.title')} />
      <EmptyState>
        <EmptyState.Body>{t('wsp.team.inviteHint')}</EmptyState.Body>
      </EmptyState>
    </>
  );
}
