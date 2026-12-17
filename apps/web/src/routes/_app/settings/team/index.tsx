import { memberListQuery, pendingInviteQuery, selectPendingInvites, selectTeam, selectTeamAccess } from '@gearlivo/sdk';
import type { PendingInvite, TeamMember } from '@gearlivo/sdk';
import { useQuery, useSdk, useSession } from '@gearlivo/sdk/react';
import { Button, DataTable, DisabledReason, EmptyState, OrgDate, useT } from '@gearlivo/ui-web';
import type { DataTableColumn, DataTableQuery } from '@gearlivo/ui-web';
import { Link, createFileRoute } from '@tanstack/react-router';
import { useCallback, useMemo, useState } from 'react';
import { ForbiddenError } from '../../../../app/errors.ts';
import { InviteDialog } from '../../../../app/invite-dialog.tsx';
import { PageHeader, useHomeCrumb } from '../../../../app/page-header.tsx';
import { useAction } from '../../../../app/use-action.ts';
import { useCommandGate } from '../../../../app/use-command-gate.ts';

export const Route = createFileRoute('/_app/settings/team/')({
  beforeLoad: ({ context }) => {
    // WSP-036: owner manages, operations reads, warehouse and technician see nothing.
    if (selectTeamAccess(context.sdk.session.store.getSnapshot().role) === 'none') throw new ForbiddenError();
  },
  component: TeamPage,
});

const pageSize = 50;
const maxResends = 3;

// WSP-S06 and WSP-S07: the members table from the synced copy, the pending invites, and the one primary "Invite member" for owners.
function TeamPage() {
  const t = useT();
  const sdk = useSdk();
  const home = useHomeCrumb();
  const access = selectTeamAccess(useSession().role);
  const members = useQuery(memberListQuery({ status: 'active' }), selectTeam);
  const nowMs = useMemo(() => sdk.now(), [sdk]);
  const selectInvites = useCallback((rows: Parameters<typeof selectPendingInvites>[0]) => selectPendingInvites(rows, nowMs), [nowMs]);
  const invites = useQuery(pendingInviteQuery(), selectInvites);
  const [query, setQuery] = useState<DataTableQuery>({ page: 1 });
  const [inviteOpen, setInviteOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const manage = access === 'manage';

  const columns: readonly DataTableColumn<TeamMember>[] = [
    {
      id: 'name',
      label: t('wsp.team.column.member'),
      cell: (member) =>
        manage ? (
          <Link to="/settings/team/$memberId" params={{ memberId: member.id }} className="text-link underline">
            {member.displayName}
          </Link>
        ) : (
          member.displayName
        ),
    },
    { id: 'email', label: t('wsp.team.column.email'), cell: (member) => member.email ?? '' },
    { id: 'role', label: t('wsp.team.column.role'), cell: (member) => t(`wsp.role.${member.role}`) },
    { id: 'status', label: t('wsp.team.column.status'), cell: () => t('wsp.team.status.active') },
    { id: 'joined', label: t('wsp.team.column.joined'), cell: (member) => (member.joinedAt === null ? '' : <OrgDate value={member.joinedAt} kind="date" />) },
  ];
  const visible = members.data.slice((query.page - 1) * pageSize, query.page * pageSize);
  const showHint = !members.loading && members.data.length <= 1 && invites.data.length === 0;

  return (
    <>
      <PageHeader crumbs={[home, { label: t('shl.nav.settings') }, { label: t('wsp.team.title') }]} title={t('wsp.team.title')} />
      {manage ? (
        <div>
          <Button
            onClick={() => {
              setInviteOpen(true);
            }}
          >
            {t('wsp.team.invite')}
          </Button>
        </div>
      ) : null}
      <div role="status" aria-live="polite" className="text-body">
        {notice}
      </div>
      <section aria-labelledby="team-members" className="flex flex-col gap-2">
        <h2 id="team-members" className="text-title-section">
          {t('wsp.team.members')}
        </h2>
        <DataTable
          columns={columns}
          rows={visible}
          getRowId={(member) => member.id}
          query={query}
          onQueryChange={setQuery}
          totalCount={members.data.length}
          pageSize={pageSize}
          caption={t('wsp.team.caption')}
          state={members.loading ? 'loading' : 'ready'}
        />
      </section>
      {showHint ? (
        <EmptyState>
          <EmptyState.Body>{t('wsp.team.inviteHint')}</EmptyState.Body>
        </EmptyState>
      ) : null}
      {manage && invites.data.length > 0 ? (
        <section aria-labelledby="team-pending" className="flex flex-col gap-2">
          <h2 id="team-pending" className="text-title-section">
            {t('wsp.team.pending', { count: invites.data.length })}
          </h2>
          <ul className="flex flex-col gap-2">
            {invites.data.map((invite) => (
              <PendingInviteRow key={invite.id} invite={invite} onNotice={setNotice} />
            ))}
          </ul>
        </section>
      ) : null}
      {manage ? (
        <InviteDialog
          open={inviteOpen}
          onOpenChange={setInviteOpen}
          onSent={(email) => {
            setNotice(t('wsp.invite.sent', { email }));
          }}
        />
      ) : null}
    </>
  );
}

function PendingInviteRow({ invite, onNotice }: { readonly invite: PendingInvite; readonly onNotice: (text: string) => void }) {
  const t = useT();
  const resend = useAction('member.resendInvite');
  const revoke = useAction('member.revokeInvite');
  const resendGate = useCommandGate(resend.handle, 'member.manage');
  const revokeGate = useCommandGate(revoke.handle, 'member.manage');
  const limitReached = invite.resendCount >= maxResends;
  const resendReason = limitReached ? 'wsp.team.invite.resendLimit' : resendGate.reasonKey;

  async function run(kind: 'resend' | 'revoke'): Promise<void> {
    const action = kind === 'resend' ? resend : revoke;
    const outcome = await action.run({ inviteId: invite.id });
    if (outcome.kind === 'committed') onNotice(t(kind === 'resend' ? 'wsp.team.invite.resent' : 'wsp.team.invite.revoked', { email: invite.email }));
  }

  const failure = resend.failure ?? revoke.failure;
  return (
    <li className="flex flex-wrap items-center gap-2" data-pending-invite="">
      <span className="text-body">{invite.email}</span>
      <span className="text-body text-muted-foreground">{t(`wsp.role.${invite.role}`)}</span>
      <span className="text-body text-muted-foreground">
        {t('wsp.team.invite.expires')} <OrgDate value={invite.expiresAt} kind="date" />
      </span>
      <DisabledReason variant="summary" disabled={resendReason !== undefined}>
        <DisabledReason.Target>
          <Button
            variant="outline"
            size="sm"
            aria-label={t('wsp.team.invite.resendLabel', { email: invite.email })}
            onClick={() => {
              if (resendReason === undefined) void run('resend');
            }}
          >
            {t('wsp.team.invite.resend')}
          </Button>
        </DisabledReason.Target>
        <DisabledReason.Text>{resendReason === undefined ? '' : t(resendReason)}</DisabledReason.Text>
      </DisabledReason>
      <DisabledReason variant="summary" disabled={revokeGate.reasonKey !== undefined}>
        <DisabledReason.Target>
          <Button
            variant="outline"
            size="sm"
            aria-label={t('wsp.team.invite.revokeLabel', { email: invite.email })}
            onClick={() => {
              if (revokeGate.allowed) void run('revoke');
            }}
          >
            {t('wsp.team.invite.revoke')}
          </Button>
        </DisabledReason.Target>
        <DisabledReason.Text>{revokeGate.reasonKey === undefined ? '' : t(revokeGate.reasonKey)}</DisabledReason.Text>
      </DisabledReason>
      {failure === undefined ? null : (
        <p role="alert" className="text-caption text-danger-subtle-foreground">
          {t(failure.copyKey)}
        </p>
      )}
    </li>
  );
}
