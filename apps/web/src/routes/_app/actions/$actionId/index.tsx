import { assetDetailQuery, canDo, completionTarget, memberListQuery, selectActionProgress, selectActionSteps, selectAssetDetail, selectTeam } from '@gearlivo/sdk';
import type { ActionDetail } from '@gearlivo/sdk';
import { useAction as useActionDetail, useCan, useQuery, useSdk, useSession } from '@gearlivo/sdk/react';
import { actionStartSchema } from '@gearlivo/contracts';
import {
  ActionStepList,
  ActionTimeline,
  Button,
  DetailLayout,
  DisabledReason,
  LoadingSkeleton,
  OrgDate,
  RecordHeader,
  StateBadge,
  useT,
} from '@gearlivo/ui-web';
import type { TimelineEvent } from '@gearlivo/ui-web';
import { Link, createFileRoute, useRouter } from '@tanstack/react-router';
import { useState } from 'react';
import { ActionStepRoutes } from '../../../../app/actions/step-routes.ts';
import { AssignDialog } from '../../../../app/actions/assign-dialog.tsx';
import { EvidenceCapture } from '../../../../app/actions/evidence-capture.tsx';
import { blockedBadgeValue, eventKey, typeWord } from '../../../../app/actions/labels.ts';
import { NoteDialog } from '../../../../app/actions/note-dialog.tsx';
import { BlockDialog, CancelDialog, UnblockDialog } from '../../../../app/actions/reason-dialogs.tsx';
import { useActionGate } from '../../../../app/actions/use-action-gate.ts';
import { Freshness } from '../../../../app/freshness.tsx';
import { GatedPrimary } from '../../../../app/gated-primary.tsx';
import { requireCanSee } from '../../../../app/guards.ts';
import { NotAvailable } from '../../../../app/not-available.tsx';
import { PageCrumbs, useHomeCrumb } from '../../../../app/page-header.tsx';
import { actionGroup, actionTypeGroup, blockedReasonGroup } from '../../../../app/state-groups.ts';
import { useAction } from '../../../../app/use-action.ts';

export const Route = createFileRoute('/_app/actions/$actionId/')({
  beforeLoad: ({ context }) => {
    requireCanSee(context, 'action.read');
  },
  loader: async ({ context }) => {
    await context.i18n.enterRoute(['sa', 'gp', 'cmd']);
  },
  component: ActionDetailPage,
});

type DialogKind = 'assign' | 'reassign' | 'block' | 'unblock' | 'cancel';

const closed = new Set(['completed', 'cancelled']);

function stepRoute(kind: 'handover' | 'return' | 'inspection'): { readonly permission: 'handover.scanOut' | 'return.scanIn' | 'inspection.record'; readonly labelKey: string } {
  return ActionStepRoutes[kind];
}

// SA-S02: who has it, what is next, what changed. One primary next step by state and role (SA-056); completion is the owning screen's command, never a generic Complete (SA-072).
function ActionDetailPage() {
  const t = useT();
  const sdk = useSdk();
  const router = useRouter();
  const home = useHomeCrumb();
  const { role, userId } = useSession();
  const { actionId } = Route.useParams();
  const detail = useActionDetail(actionId);
  const team = useQuery(memberListQuery(), selectTeam);
  const unit = useQuery(assetDetailQuery(detail.data?.assetId ?? ''), selectAssetDetail);
  const start = useAction('action.start');
  const assignee = detail.data?.assigneeId === userId && userId !== undefined;
  const startGate = useActionGate(start.handle, 'action.start', assignee);
  const scope = assignee ? { satisfied: ['assigned' as const] } : undefined;
  const canAssign = useCan('action.assign');
  const canCancel = useCan('action.cancel');
  const canBlock = useCan('action.block', scope);
  const canUnblock = useCan('action.unblock', scope);
  const canNote = useCan('action.addObservation', scope);
  const canApprove = useCan('action.approve', { satisfied: ['not_proposer_or_solo'] });
  const [dialog, setDialog] = useState<DialogKind | undefined>(undefined);
  const [noteEvent, setNoteEvent] = useState<string | undefined>(undefined);
  const [flash, setFlash] = useState<string | undefined>(undefined);

  if (detail.loading) {
    return (
      <DetailLayout variant="stacked">
        <DetailLayout.Header>
          <LoadingSkeleton shape="line" count={3} />
        </DetailLayout.Header>
      </DetailLayout>
    );
  }
  const action = detail.data;
  if (action === undefined) return <NotAvailable variant="404" />;

  const target = completionTarget(action.type, action.id, action.assetId);
  const stepAllowed = target !== undefined && canDo(role, stepRoute(target.kind).permission, scope);
  const names = new Map(team.data.map((member) => [member.userId, member.displayName]));
  const nameOf = (id: string | null): string | undefined => (id === null ? undefined : id === userId ? t('sa.list.you') : (names.get(id) ?? t('sa.list.someone')));
  const progress = selectActionProgress(action.type, action.lines, action.evidence);
  const steps = selectActionSteps(action, progress).map((step) => ({
    id: step.id,
    label: t(step.labelKey),
    status: step.status,
    ...(step.evidence === undefined ? {} : { evidence: step.evidence }),
    ...(step.status === 'blocked' && action.blockedReason !== null ? { blockedReason: t('sa.flag.blockedReason', { reason: t(`sa.blocked.${blockedBadgeValue(action.blockedReason)}`) }) } : {}),
  }));
  const open = !closed.has(action.state);
  const startStatus = start.handle.state?.status;
  const stale = start.failure?.problem?.code === 'STALE_STATE';
  const noteEvents = new Set(action.notes.map((note) => note.eventId));

  async function runStart(): Promise<void> {
    if (action === undefined || !startGate.allowed) return;
    const parsed = actionStartSchema.safeParse({ action_id: action.id, expected_version: action.rowVersion, occurred_at: new Date(sdk.now()).toISOString() });
    if (!parsed.success) return;
    await start.run(parsed.data);
  }

  const events: TimelineEvent[] = action.events.map((event) => {
    const note = action.notes.find((entry) => entry.eventId === event.id);
    const own = event.actorId !== null && event.actorId === userId;
    const actor = nameOf(event.actorId);
    return {
      id: event.id,
      happenedAt: event.occurredAt,
      ...(actor === undefined ? {} : { actor }),
      kind: event.kind,
      summary: (
        <span className="flex flex-col gap-2">
          <span>{t(eventKey(event.kind))}</span>
          {note === undefined ? null : <span>{t('sa.detail.noteBy', { body: note.body })}</span>}
          {own && canNote && !noteEvents.has(event.id) ? (
            <Button
              size="sm"
              variant="outline"
              className="self-start"
              onClick={() => {
                setNoteEvent(event.id);
              }}
            >
              {t('sa.detail.addNote')}
            </Button>
          ) : null}
        </span>
      ),
    };
  });

  const stepHref = target !== undefined && stepAllowed && action.state === 'executing' ? target.href : undefined;
  const openStep =
    stepHref === undefined
      ? undefined
      : () => {
          router.history.push(stepHref);
        };
  const primary = (() => {
    if (action.state === 'approved' && canAssign) return <GatedPrimary reasonKey={undefined} pendingLabel={undefined} onClick={() => { setDialog('assign'); }}>{t('sa.detail.assign')}</GatedPrimary>;
    if (action.state === 'assigned') {
      if (assignee || !canAssign) {
        const reasonKey = assignee ? startGate.reasonKey : 'sa.detail.onlyAssignee';
        return (
          <GatedPrimary reasonKey={reasonKey} pendingLabel={start.saving ? t('cmd.status.pending.saving') : undefined} onClick={() => void runStart()}>
            {t('sa.detail.start')}
          </GatedPrimary>
        );
      }
      return <GatedPrimary reasonKey={undefined} pendingLabel={undefined} onClick={() => { setDialog('reassign'); }}>{t('sa.detail.reassign')}</GatedPrimary>;
    }
    if (action.state === 'executing' && stepHref !== undefined && target !== undefined) {
      return (
        <GatedPrimary asChild reasonKey={undefined} pendingLabel={undefined}>
          <a
            href={stepHref}
            onClick={(event) => {
              event.preventDefault();
              router.history.push(stepHref);
            }}
          >
            {t(stepRoute(target.kind).labelKey)}
          </a>
        </GatedPrimary>
      );
    }
    if (action.state === 'blocked' && canUnblock) return <GatedPrimary reasonKey={undefined} pendingLabel={undefined} onClick={() => { setDialog('unblock'); }}>{t('sa.detail.unblock')}</GatedPrimary>;
    if (action.state === 'proposed' && canApprove) {
      return (
        <Button asChild>
          <Link to="/actions/approvals">{t('sa.approvals.title')}</Link>
        </Button>
      );
    }
    return null;
  })();

  const secondary = (label: string, kind: DialogKind, visible: boolean) =>
    visible ? (
      <Button
        variant="outline"
        onClick={() => {
          setDialog(kind);
        }}
      >
        {label}
      </Button>
    ) : null;
  const dialogProps = {
    actionId: action.id,
    rowVersion: action.rowVersion,
    assigned: assignee,
    onDone: () => {
      setFlash('sa.detail.saved');
    },
  };
  const reassignable = canAssign && (action.state === 'assigned' || action.state === 'executing' || action.state === 'blocked');
  const showReassignSecondary = reassignable && !(action.state === 'assigned' && !assignee && canAssign);

  return (
    <>
      <DetailLayout>
        <DetailLayout.Header>
          <RecordHeader>
            <PageCrumbs crumbs={[home, { label: t('sa.detail.crumb'), to: '/actions' }, { label: typeWord(t, action.type) }]} />
            <RecordHeader.Identifier>{typeWord(t, action.type)}</RecordHeader.Identifier>
            <RecordHeader.Title>{titleOf(action, unit.data === undefined ? undefined : unit.data.businessId, t)}</RecordHeader.Title>
            <RecordHeader.State>
              <StateBadge group={actionTypeGroup} value={action.type} />
              <StateBadge group={actionGroup} value={action.state} />
              {action.blockedReason === null ? null : <StateBadge group={blockedReasonGroup} value={action.blockedReason} />}
            </RecordHeader.State>
            <RecordHeader.Meta>
              <Freshness />
            </RecordHeader.Meta>
            <RecordHeader.Actions>
              {open ? primary : null}
              {open ? secondary(t('sa.detail.reassign'), 'reassign', showReassignSecondary) : null}
              {open ? secondary(t('sa.detail.block'), 'block', canBlock && (action.state === 'assigned' || action.state === 'executing' || action.state === 'approved')) : null}
              {open ? secondary(t('sa.detail.cancel'), 'cancel', canCancel) : null}
            </RecordHeader.Actions>
            <p role="status" aria-live="polite" className="text-caption text-muted-foreground">
              {startStatus === 'queued' ? t('sa.detail.startQueued') : startStatus === 'synced' ? t('sa.detail.saved') : flash === undefined ? '' : t(flash)}
            </p>
            {stale ? (
              <p role="alert" className="text-caption text-danger-subtle-foreground">
                {t('sa.detail.stale')}
              </p>
            ) : start.failure === undefined ? null : (
              <p role="alert" className="text-caption text-danger-subtle-foreground">
                {t(start.failure.copyKey)}
              </p>
            )}
          </RecordHeader>
        </DetailLayout.Header>
        <DetailLayout.Main>
          <section aria-labelledby="terms-title" className="flex flex-col gap-2">
            <h2 id="terms-title" className="text-title-section">
              {t('sa.detail.terms')}
            </h2>
            <div className="flex flex-col gap-2">
              <p>{nameOf(action.assigneeId) === undefined ? t('sa.detail.unassigned') : t('sa.detail.assignee', { name: nameOf(action.assigneeId) ?? '' })}</p>
              <p className="flex flex-wrap items-baseline gap-2">
                <span className="text-muted-foreground">{t('sa.detail.dueLabel')}</span>
                {action.dueAt === null ? t('sa.detail.notScheduled') : <OrgDate value={action.dueAt} kind="datetime" />}
              </p>
              <LinesList action={action} />
            </div>
          </section>
          <section aria-labelledby="steps-title" className="flex flex-col gap-2">
            <h2 id="steps-title" className="text-title-section">
              {t('sa.detail.stepsTitle')}
            </h2>
            <ActionStepList steps={steps} {...(openStep === undefined ? {} : { onOpenStep: openStep })} />
            {action.state === 'executing' && stepHref === undefined ? (
              <DisabledReason variant="inline" disabled>
                <DisabledReason.Target>
                  <span />
                </DisabledReason.Target>
                <DisabledReason.Text>{t('sa.detail.noStepAccess')}</DisabledReason.Text>
              </DisabledReason>
            ) : null}
          </section>
          <div className="flex flex-col gap-2">
            <h2 className="text-title-section">{t('sa.detail.evidenceTitle')}</h2>
            <EvidenceCapture action={action} assigned={assignee} />
          </div>
        </DetailLayout.Main>
        <DetailLayout.Side>
          <div className="flex flex-col gap-2">
            <h2 className="text-title-section">{t('sa.detail.history')}</h2>
            <ActionTimeline events={events} />
          </div>
        </DetailLayout.Side>
      </DetailLayout>
      <AssignDialog
        actionId={action.id}
        type={action.type}
        rowVersion={action.rowVersion}
        reassign={dialog === 'reassign'}
        open={dialog === 'assign' || dialog === 'reassign'}
        onOpenChange={(next) => {
          if (!next) setDialog(undefined);
        }}
        onDone={dialogProps.onDone}
      />
      <BlockDialog {...dialogProps} open={dialog === 'block'} onOpenChange={(next) => { if (!next) setDialog(undefined); }} />
      <UnblockDialog {...dialogProps} open={dialog === 'unblock'} onOpenChange={(next) => { if (!next) setDialog(undefined); }} />
      <CancelDialog {...dialogProps} open={dialog === 'cancel'} onOpenChange={(next) => { if (!next) setDialog(undefined); }} />
      <NoteDialog
        actionId={action.id}
        eventId={noteEvent}
        assigned={assignee}
        onOpenChange={(next) => {
          if (!next) setNoteEvent(undefined);
        }}
        onDone={dialogProps.onDone}
      />
    </>
  );
}

function titleOf(action: ActionDetail, unitId: string | undefined, t: ReturnType<typeof useT>): string {
  if (unitId !== undefined) return t('sa.target.asset', { id: unitId });
  if (action.rentalId !== null) return t('sa.target.rental', { count: action.lines.filter((line) => !line.removed).length });
  return t('sa.target.none');
}

function LinesList({ action }: { readonly action: ActionDetail }) {
  const t = useT();
  const lines = action.lines.filter((line) => !line.removed);
  if (lines.length === 0) return null;
  return (
    <div>
      <h3 className="text-label">{t('sa.detail.lines')}</h3>
      <ul className="list-disc pl-4">
        {lines.map((line) => (
          <li key={line.id}>{[line.businessId, line.modelName, line.recipientName].filter((part) => part !== null).join(' · ') || line.rentalLineId}</li>
        ))}
      </ul>
    </div>
  );
}
