import { memberChangeRoleSchema, memberRoles, memberRemoveSchema } from '@gearlivo/contracts';
import { memberDetailQuery, ownerCountQuery, selectOwnerCount, selectTeamMember } from '@gearlivo/sdk';
import { useQuery } from '@gearlivo/sdk/react';
import {
  Button,
  ConfirmDangerous,
  DetailLayout,
  DisabledReason,
  Label,
  LoadingSkeleton,
  OrgDate,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  useT,
} from '@gearlivo/ui-web';
import { createFileRoute, useRouter } from '@tanstack/react-router';
import { useState } from 'react';
import { requireCan } from '../../../../app/guards.ts';
import { NotAvailable } from '../../../../app/not-available.tsx';
import { PageHeader, useHomeCrumb } from '../../../../app/page-header.tsx';
import { useAction } from '../../../../app/use-action.ts';
import { useCommandGate } from '../../../../app/use-command-gate.ts';

export const Route = createFileRoute('/_app/settings/team/$memberId')({
  beforeLoad: ({ context }) => {
    // WSP-S08 is owner only; operations can read the list but never open a member.
    requireCan(context, 'member.manage');
  },
  loader: async ({ context }) => {
    const result = await context.identity.me();
    const orgId = context.sdk.session.store.getSnapshot().orgId;
    if (result.kind !== 'ok') return { orgName: '' };
    return { orgName: (result.me.memberships.find((entry) => entry.orgId === orgId) ?? result.me.memberships[0])?.orgName ?? '' };
  },
  component: MemberPage,
});

type ConfirmKind = 'demote' | 'remove';

// WSP-S08: change the role (demoting an owner asks first, WSP-033), remove from the team (asks first), and the last-owner guard (WSP-016).
function MemberPage() {
  const t = useT();
  const home = useHomeCrumb();
  const router = useRouter();
  const { memberId } = Route.useParams();
  const { orgName } = Route.useLoaderData();
  const member = useQuery(memberDetailQuery(memberId), selectTeamMember);
  const owners = useQuery(ownerCountQuery(), selectOwnerCount);
  const changeRole = useAction('member.changeRole');
  const remove = useAction('member.remove');
  const roleGate = useCommandGate(changeRole.handle, 'member.manage');
  const removeGate = useCommandGate(remove.handle, 'member.manage');
  const [selected, setSelected] = useState<string | undefined>(undefined);
  const [confirm, setConfirm] = useState<ConfirmKind | undefined>(undefined);
  const [notice, setNotice] = useState('');

  if (member.loading || owners.loading) {
    return (
      <DetailLayout variant="stacked">
        <DetailLayout.Header>
          <LoadingSkeleton shape="line" count={3} />
        </DetailLayout.Header>
      </DetailLayout>
    );
  }
  const current = member.data;
  if (current === undefined) return <NotAvailable variant="404" />;

  const role = selected ?? current.role;
  const dirty = role !== current.role;
  const active = current.status === 'active';
  const lastOwner = active && current.role === 'owner' && owners.data <= 1;
  const lastOwnerText = t('wsp.member.lastOwnerReason', { org: orgName });
  const saveReason = lastOwner ? lastOwnerText : roleGate.reasonKey === undefined ? undefined : t(roleGate.reasonKey);
  const removeReason = lastOwner ? lastOwnerText : removeGate.reasonKey === undefined ? undefined : t(removeGate.reasonKey);
  const failure = changeRole.failure ?? remove.failure;

  async function saveRole(): Promise<void> {
    const parsed = memberChangeRoleSchema.safeParse({ memberId: current?.id, role });
    if (!parsed.success) return;
    setNotice('');
    const outcome = await changeRole.run(parsed.data);
    if (outcome.kind === 'committed') setNotice(t('wsp.member.saved'));
  }

  async function removeMember(): Promise<void> {
    const parsed = memberRemoveSchema.safeParse({ memberId: current?.id });
    if (!parsed.success) return;
    const outcome = await remove.run(parsed.data);
    if (outcome.kind === 'committed') await router.navigate({ to: '/settings/team' });
  }

  function onSave(): void {
    if (saveReason !== undefined || !dirty) return;
    if (current?.role === 'owner') setConfirm('demote');
    else void saveRole();
  }

  function onConfirm(): void {
    const kind = confirm;
    setConfirm(undefined);
    if (kind === 'demote') void saveRole();
    if (kind === 'remove') void removeMember();
  }

  return (
    <DetailLayout variant="stacked">
      <DetailLayout.Header>
        <PageHeader crumbs={[home, { label: t('shl.nav.settings') }, { label: t('wsp.team.title'), to: '/settings/team' }, { label: current.displayName }]} title={current.displayName} />
      </DetailLayout.Header>
      <DetailLayout.Main>
        <dl className="grid max-w-read grid-cols-[auto_1fr] gap-x-4 gap-y-2">
          <dt className="text-label">{t('wsp.member.email')}</dt>
          <dd>{current.email ?? ''}</dd>
          <dt className="text-label">{t('wsp.member.role')}</dt>
          <dd>{t(`wsp.role.${current.role}`)}</dd>
          <dt className="text-label">{t('wsp.member.status')}</dt>
          <dd>{active ? t('wsp.team.status.active') : t('wsp.team.formerMember')}</dd>
          {current.joinedAt === null ? null : (
            <>
              <dt className="text-label">{t('wsp.member.joined')}</dt>
              <dd>
                <OrgDate value={current.joinedAt} kind="date" />
              </dd>
            </>
          )}
        </dl>
        {active ? (
          <>
            <section aria-labelledby="member-role" className="flex max-w-read flex-col gap-2">
              <Label htmlFor="member-role">{t('wsp.member.role')}</Label>
              <Select value={role} disabled={lastOwner || roleGate.reasonKey !== undefined} onValueChange={setSelected}>
                <SelectTrigger id="member-role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {memberRoles.map((entry) => (
                    <SelectItem key={entry} value={entry}>
                      {t(`wsp.role.${entry}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <DisabledReason disabled={saveReason !== undefined}>
                <DisabledReason.Target>
                  <Button disabled={saveReason === undefined && !dirty} aria-busy={changeRole.pending ? true : undefined} onClick={onSave}>
                    {changeRole.pending ? t('cmd.status.pending.saving') : t('wsp.member.saveRole')}
                  </Button>
                </DisabledReason.Target>
                <DisabledReason.Text>{saveReason ?? ''}</DisabledReason.Text>
              </DisabledReason>
            </section>
            <div role="status" aria-live="polite" className="text-body">
              {notice}
            </div>
            {failure === undefined ? null : (
              <p role="alert" className="text-caption text-danger-subtle-foreground">
                {t(failure.copyKey)}
              </p>
            )}
            <section aria-labelledby="member-danger" className="flex max-w-read flex-col gap-2 border-t border-border pt-4">
              <h2 id="member-danger" className="text-title-section">
                {t('wsp.member.dangerZone')}
              </h2>
              <DisabledReason disabled={removeReason !== undefined}>
                <DisabledReason.Target>
                  <Button
                    variant="destructive"
                    onClick={() => {
                      if (removeReason === undefined) setConfirm('remove');
                    }}
                  >
                    {t('wsp.member.remove')}
                  </Button>
                </DisabledReason.Target>
                <DisabledReason.Text>{removeReason ?? ''}</DisabledReason.Text>
              </DisabledReason>
            </section>
          </>
        ) : null}
      </DetailLayout.Main>
      <ConfirmDangerous
        open={confirm !== undefined}
        onOpenChange={(open) => {
          if (!open) setConfirm(undefined);
        }}
        onConfirm={onConfirm}
        needsConnection={roleGate.reason === 'needs-connection'}
      >
        {confirm === 'remove' ? (
          <>
            <ConfirmDangerous.Title>{t('wsp.member.remove')}</ConfirmDangerous.Title>
            <ConfirmDangerous.Consequence>{t('wsp.member.removeConfirm', { name: current.displayName, org: orgName, count: 0 })}</ConfirmDangerous.Consequence>
            <ConfirmDangerous.Cancel />
            <ConfirmDangerous.Confirm>{t('wsp.member.remove')}</ConfirmDangerous.Confirm>
          </>
        ) : (
          <>
            <ConfirmDangerous.Title>{t('wsp.member.demoteTitle')}</ConfirmDangerous.Title>
            <ConfirmDangerous.Consequence>{t('wsp.member.demoteConfirm', { name: current.displayName, role: t(`wsp.role.${role}`), org: orgName })}</ConfirmDangerous.Consequence>
            <ConfirmDangerous.Cancel />
            <ConfirmDangerous.Confirm>{t('wsp.member.saveRole')}</ConfirmDangerous.Confirm>
          </>
        )}
      </ConfirmDangerous>
    </DetailLayout>
  );
}
