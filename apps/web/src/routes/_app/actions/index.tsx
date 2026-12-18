import { groupActions, overdueDays, selectTeam, memberListQuery } from '@gearlivo/sdk';
import type { ActionGroup, ActionRow } from '@gearlivo/sdk';
import { useCan, useOpenActions, useQuery, useSdk, useSession, useSlice2Abilities } from '@gearlivo/sdk/react';
import { ActionCard, EmptyState, LoadingSkeleton, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Label, useT, useUi } from '@gearlivo/ui-web';
import { Link, createFileRoute } from '@tanstack/react-router';
import { useMemo } from 'react';
import { z } from 'zod';
import { targetText, typeWord } from '../../../app/actions/labels.ts';
import { Freshness } from '../../../app/freshness.tsx';
import { requireCanSee } from '../../../app/guards.ts';
import { PageHeader, useHomeCrumb } from '../../../app/page-header.tsx';

const viewAll = 'all';
const viewMine = 'mine';
const byDue = 'due';
const byType = 'type';

const searchSchema = z.object({
  view: z.enum(['mine', 'all']).optional().catch(undefined),
  by: z.enum(['due', 'type']).optional().catch(undefined),
});

export const Route = createFileRoute('/_app/actions/')({
  validateSearch: searchSchema,
  beforeLoad: ({ context }) => {
    requireCanSee(context, 'action.read');
  },
  loader: async ({ context }) => {
    await context.i18n.enterRoute(['sa', 'cmd']);
  },
  component: ActionsPage,
});

function groupLabel(t: ReturnType<typeof useT>, group: ActionGroup): string {
  return group.by === 'type' ? typeWord(t, group.key) : t(`sa.group.${group.key}`);
}

// SA-S05, SA-048, SA-067: a typed list, never a board. Grouped by due bucket or by kind of job; a row opens the detail.
function ActionsPage() {
  const t = useT();
  const sdk = useSdk();
  const { orgTimeZone } = useUi();
  const { userId } = useSession();
  const home = useHomeCrumb();
  const navigate = Route.useNavigate();
  const { view = 'all', by = 'due' } = Route.useSearch();
  const canPropose = useCan('action.propose');
  const abilities = useSlice2Abilities();
  const canApprove = abilities.approveDepositAdjustmentPossible || abilities.rejectDepositAdjustmentPossible;
  const open = useOpenActions();
  const team = useQuery(memberListQuery(), selectTeam);
  const names = useMemo(() => new Map(team.data.map((member) => [member.userId, member.displayName])), [team.data]);
  const rows = view === 'mine' ? open.data.filter((row) => row.assigneeId === userId) : open.data;
  const groups = groupActions(rows, by, sdk.now(), orgTimeZone);

  function assigneeOf(row: ActionRow): string | undefined {
    if (row.assigneeId === null) return undefined;
    if (row.assigneeId === userId) return t('sa.list.you');
    return names.get(row.assigneeId) ?? t('sa.list.someone');
  }

  return (
    <>
      <PageHeader crumbs={[home, { label: t('sa.list.title') }]} title={t('sa.list.title')} />
      <div className="flex flex-wrap items-end gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="actions-view">{t('sa.list.view')}</Label>
          <Select
            value={view}
            onValueChange={(next) => {
              void navigate({ search: (previous) => ({ ...previous, view: next === 'mine' ? 'mine' : 'all' }) });
            }}
          >
            <SelectTrigger id="actions-view" className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={viewAll}>{t('sa.list.all')}</SelectItem>
              <SelectItem value={viewMine}>{t('sa.list.mine')}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="actions-group">{t('sa.list.groupBy')}</Label>
          <Select
            value={by}
            onValueChange={(next) => {
              void navigate({ search: (previous) => ({ ...previous, by: next === 'type' ? 'type' : 'due' }) });
            }}
          >
            <SelectTrigger id="actions-group" className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={byDue}>{t('sa.list.byDue')}</SelectItem>
              <SelectItem value={byType}>{t('sa.list.byType')}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {canApprove ? (
          <Link to="/actions/approvals" className="text-link underline">
            {t('sa.approvals.title')}
          </Link>
        ) : null}
        <Freshness />
      </div>
      {open.loading ? (
        <LoadingSkeleton shape="card" count={3} />
      ) : rows.length === 0 ? (
        <EmptyState variant={view === 'mine' ? 'all-clear' : 'first-run'}>
          <EmptyState.Body>{view === 'mine' ? t('sa.list.emptyMine') : canPropose ? t('sa.list.empty') : t('sa.list.emptyMine')}</EmptyState.Body>
        </EmptyState>
      ) : (
        groups.map((group) => (
          <section key={group.key} aria-labelledby={`group-${group.key}`} className="flex flex-col gap-2">
            <h2 id={`group-${group.key}`} className="text-title-section">
              {t('sa.list.groupLabel', { label: groupLabel(t, group), count: group.rows.length })}
            </h2>
            <ul className="grid gap-4 md:grid-cols-2">
              {group.rows.map((row) => {
                const assignee = assigneeOf(row);
                const overdue = overdueDays(row.dueAt, sdk.now());
                return (
                  <li key={row.id}>
                    <ActionCard
                      type={row.type}
                      state={row.state}
                      {...(row.blockedReason === null ? {} : { blockedReason: row.blockedReason })}
                      target={`${typeWord(t, row.type)}: ${targetText(t, row)}`}
                      {...(assignee === undefined ? {} : { assignee })}
                      {...(row.dueAt === null ? {} : { dueAt: row.dueAt })}
                      {...(overdue === undefined ? {} : { overdueDays: overdue })}
                      onOpen={() => {
                        void navigate({ to: '/actions/$actionId', params: { actionId: row.id } });
                      }}
                    />
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
    </>
  );
}
