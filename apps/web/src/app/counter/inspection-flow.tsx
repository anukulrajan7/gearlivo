import { assetDetailQuery, selectAssetDetail } from '@gearlivo/sdk';
import { useAssetEvidence, useCan, useCommand, useEvidenceUpload, useInspection, useQuery, useSession, useSlice2Commands } from '@gearlivo/sdk/react';
import type { Problem } from '@gearlivo/contracts';
import { Button, DisabledReason, EvidenceGrid, InspectionChecklist, Label, LoadingSkeleton, StateBadge, inspectionCheckKeys, useT } from '@gearlivo/ui-web';
import type { CheckResult, InspectionCheckKey, InspectionFindingType, InspectionGrade } from '@gearlivo/ui-web';
import { Link } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import { readSend } from '../command-attempt.ts';
import type { Attempt } from '../command-attempt.ts';
import { NotAvailable } from '../not-available.tsx';
import { assetGroup } from '../state-groups.ts';
import { PageHeader, useHomeCrumb } from '../page-header.tsx';
import { problemText, retryOptions, sendAttempt, textOf, toSent, useConnected } from './counter-common.tsx';
import type { Attempt as RecordAttempt } from './counter-state.ts';
import { useRentalAction } from '../use-rental-action.ts';

const unknownState = 'unknown';

export interface BlockerLine {
  readonly code: string;
  readonly count: number;
}

// GP-054: the closed blocker list of a refused markReady, read from extensions.blockers.
export function blockersOf(problem: Problem): readonly BlockerLine[] {
  const list = problem.extensions?.['blockers'];
  if (!Array.isArray(list)) return [];
  return list.flatMap((entry: unknown): BlockerLine[] => {
    if (typeof entry !== 'object' || entry === null) return [];
    const { code, count } = entry as Record<string, unknown>;
    return typeof code === 'string' ? [{ code, count: typeof count === 'number' ? count : 1 }] : [];
  });
}

const blockerKeys: Readonly<Record<string, string>> = {
  not_passed: 'gp.inspect.blockerNotPassed',
  undecided_finding: 'gp.inspect.blockerFinding',
  open_discrepancy: 'gp.inspect.blockerDiscrepancy',
  open_service_action: 'gp.inspect.blockerService',
};

export function InspectionFlow({ assetId, queue }: { readonly assetId: string; readonly queue: readonly string[] }) {
  const t = useT();
  const home = useHomeCrumb();
  const inspection = useInspection(assetId);
  const asset = useQuery(assetDetailQuery(assetId), selectAssetDetail);
  const photos = useAssetEvidence(assetId, 'inspection');
  const uploader = useEvidenceUpload();
  const commands = useSlice2Commands();
  const ready = useRentalAction(commands.inspection.markReady);
  const propose = useCommand('action.propose');
  const start = useCommand('action.start');
  const session = useSession();
  const canMarkReady = useCan('inspection.markReady');
  const connected = useConnected();
  const [results, setResults] = useState<Partial<Record<InspectionCheckKey, CheckResult>>>({});
  const [findings, setFindings] = useState<Partial<Record<InspectionCheckKey, InspectionFindingType>>>({});
  const [grade, setGrade] = useState<InspectionGrade | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [failure, setFailure] = useState<string | undefined>(undefined);
  const [blockers, setBlockers] = useState<readonly BlockerLine[]>([]);
  const [markError, setMarkError] = useState<string | undefined>(undefined);
  const [uploadError, setUploadError] = useState<string | undefined>(undefined);
  const attempts = useRef<{ propose?: (Attempt & { readonly dueAt: string }) | undefined; proposed?: { readonly id: string; readonly version: number }; start?: Attempt | undefined }>({});
  // Apart from the others: the record is sent after they are cleared.
  const recordAttempt = useRef<(RecordAttempt & { readonly key: string }) | undefined>(undefined);

  if (inspection.loading || asset.loading) return <LoadingSkeleton shape="line" count={4} />;
  const view = inspection.data;
  const unit = asset.data;
  if (view === undefined || unit === undefined) return <NotAvailable variant="404" />;

  const failed = inspectionCheckKeys.filter((key) => results[key] === 'fail');
  const answered = inspectionCheckKeys.every((key) => results[key] !== undefined);
  const findingsDone = failed.every((key) => findings[key] !== undefined);
  const complete = answered && findingsDone && grade !== undefined;
  const passed = answered && failed.length === 0;
  const index = queue.indexOf(assetId);
  const nextAsset = index >= 0 ? queue[index + 1] : undefined;
  const offlineReason = connected ? undefined : t('gp.counter.offline');
  const unitLabel = unit.businessId;
  const waitingForInspection = view.assetState === 'inspection';

  // SA-019, SA-070: an INSPECT that already exists (assigned or approved) is only started, with the row version the replica holds. Otherwise one is proposed, then started.
  // CMD-010: an attempt without a final answer keeps its command_id (and the proposed payload), so the retry is the same request.
  async function startAction(id: string, version: number): Promise<string | undefined> {
    const prior = attempts.current.start;
    const { answer: started, attempt } = readSend(await start.submit({ action_id: id, expected_version: version }, retryOptions(prior?.commandId)), prior);
    if (started.kind === 'committed') {
      attempts.current = {};
      return id;
    }
    if (started.kind === 'rejected') {
      attempts.current = {};
      setFailure(problemText(t, started.problem));
      return undefined;
    }
    attempts.current.start = attempt;
    if (started.kind === 'refused-repeat') setFailure(t('gp.counter.refusedRepeat'));
    return undefined;
  }

  async function ensureAction(): Promise<string | undefined> {
    if (view?.actionId !== undefined && view.actionState === 'executing') return view.actionId;
    if (view?.actionId !== undefined && (view.actionState === 'assigned' || view.actionState === 'approved') && view.actionRowVersion !== undefined) {
      return startAction(view.actionId, view.actionRowVersion);
    }
    const userId = session.userId;
    if (userId === undefined) return undefined;
    if (attempts.current.proposed === undefined) {
      const prior = attempts.current.propose;
      const dueAt = prior?.dueAt ?? new Date(Date.now() + 3_600_000).toISOString();
      const sending = await propose.submit({ type: 'INSPECT', asset_id: assetId, reason_code: 'post_return', assignee_id: userId, due_at: dueAt }, retryOptions(prior?.commandId));
      const { answer: proposed, attempt } = readSend(sending, prior);
      if (proposed.kind === 'rejected') {
        attempts.current = {};
        setFailure(problemText(t, proposed.problem));
        return undefined;
      }
      if (proposed.kind !== 'committed') {
        attempts.current.propose = attempt === undefined ? undefined : { ...attempt, dueAt };
        if (proposed.kind === 'refused-repeat') setFailure(t('gp.counter.refusedRepeat'));
        return undefined;
      }
      const id = textOf(proposed.result ?? {}, 'action_id');
      const version = proposed.result?.['row_version'];
      if (id === undefined || typeof version !== 'number') return undefined;
      attempts.current = { proposed: { id, version } };
    }
    const { id, version } = attempts.current.proposed ?? { id: '', version: 0 };
    return startAction(id, version);
  }

  async function save(): Promise<void> {
    if (grade === undefined) return;
    setSaving(true);
    setFailure(undefined);
    const actionId = await ensureAction();
    if (actionId === undefined) {
      setSaving(false);
      setFailure((current) => current ?? t('gp.inspect.startFailed'));
      return;
    }
    const payload = {
      action_id: actionId,
      checks: inspectionCheckKeys.map((key) => ({ key, result: results[key] ?? 'pass' })),
      grade,
      findings: failed.flatMap((key) => {
        const type = findings[key];
        return type === undefined ? [] : [{ check_key: key, type }];
      }),
      outcome: passed ? ('ready' as const) : ('needs_repair' as const),
    };
    const key = JSON.stringify(payload);
    const prior = recordAttempt.current?.key === key ? recordAttempt.current : undefined;
    const { sent, attempt } = await sendAttempt(prior, new Date().toISOString(), (options, occurredAt) => commands.inspection.record({ ...payload, occurred_at: occurredAt }, options));
    recordAttempt.current = attempt === undefined ? undefined : { ...attempt, key };
    setSaving(false);
    if (sent.kind === 'ok') setSaved(true);
    else if (sent.kind === 'refused-repeat') setFailure(t('gp.counter.refusedRepeat'));
    else setFailure(sent.kind === 'rejected' ? problemText(t, sent.problem) : t('gp.counter.offline'));
  }

  async function markReady(): Promise<void> {
    setMarkError(undefined);
    setBlockers([]);
    const sent = toSent(await ready.run({ asset_id: assetId }));
    if (sent.kind === 'refused-repeat') setMarkError(t('cmd.error.refusedRepeat'));
    if (sent.kind === 'rejected') {
      const list = blockersOf(sent.problem);
      setBlockers(list);
      if (list.length === 0) setMarkError(problemText(t, sent.problem));
    }
  }

  async function addPhotos(files: FileList | null): Promise<void> {
    if (files === null) return;
    setUploadError(undefined);
    for (const file of Array.from(files)) {
      const outcome = await uploader.upload(file, { step: 'inspection', assetId, ...(view?.actionId === undefined ? {} : { actionId: view.actionId }) });
      if (outcome.kind === 'unsupported-type' || outcome.kind === 'too-large') setUploadError(t('gp.counter.photoRejected'));
      else if (outcome.kind !== 'uploaded') setUploadError(t('gp.counter.uploadFailed'));
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader crumbs={[home, { label: t('gp.inspect.crumb') }]} title={t('gp.inspect.title', { unit: unitLabel })} />
      <div className="flex flex-wrap items-center gap-2">
        <StateBadge group={assetGroup} value={view.assetState ?? unknownState} />
        {index >= 0 ? <p className="text-caption">{t('gp.inspect.pager', { n: index + 1, total: queue.length })}</p> : null}
      </div>
      {view.available ? (
        <p role="status" className="text-label">
          {t('gp.inspect.readyDone', { unit: unitLabel })}
        </p>
      ) : null}
      {!waitingForInspection && !view.available ? <p className="text-body">{t('gp.inspect.notInInspection')}</p> : null}
      {waitingForInspection ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <section aria-label={t('gp.inspect.checks')} className="flex flex-col gap-2">
            <InspectionChecklist
              results={results}
              onResultChange={(key, result) => {
                setSaved(false);
                setResults((all) => ({ ...all, [key]: result }));
              }}
              findings={findings}
              onFindingChange={(key, finding) => {
                setSaved(false);
                setFindings((all) => ({ ...all, [key]: finding }));
              }}
              {...(grade === undefined ? {} : { grade })}
              onGradeChange={(value) => {
                setSaved(false);
                setGrade(value);
              }}
            />
            {answered && !passed ? <p className="text-body">{t('gp.inspect.failedHold')}</p> : null}
          </section>
          <div className="flex flex-col gap-2">
            {uploadError === undefined ? null : (
              <p role="alert" className="text-body text-danger-subtle-foreground">
                {uploadError}
              </p>
            )}
            <EvidenceGrid items={photos.data.map((item) => ({ id: item.id, alt: t('gp.counter.photoOf', { unit: unitLabel }), status: item.status }))} />
            <Label htmlFor="inspection-photos">{t('gp.counter.chooseFiles')}</Label>
            {/* The accept list is a convenience. The browser only reports a MIME type, so the SDK checks that and the server decides what a stored photo is (EVD-010). */}
            <input
              id="inspection-photos"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic"
              multiple
              disabled={!connected}
              onChange={(event) => {
                void addPhotos(event.target.files);
                event.target.value = '';
              }}
            />
          </div>
        </div>
      ) : null}
      {failure === undefined ? null : (
        <p role="alert" className="text-body text-danger-subtle-foreground">
          {failure}
        </p>
      )}
      {saved ? (
        <p role="status" className="text-body">
          {t('gp.inspect.saved')}
        </p>
      ) : null}
      {blockers.length === 0 ? null : (
        <section aria-label={t('gp.inspect.blockers')} className="flex flex-col gap-2">
          <h2 className="text-label">{t('gp.inspect.blockers')}</h2>
          <ul className="flex flex-col gap-2">
            {blockers.map((blocker) => (
              <li key={blocker.code} role="alert">
                {t(blockerKeys[blocker.code] ?? 'gp.inspect.blockerNotPassed', { count: blocker.count })}
              </li>
            ))}
          </ul>
        </section>
      )}
      {markError === undefined ? null : (
        <p role="alert" className="text-body text-danger-subtle-foreground">
          {markError}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
        {waitingForInspection ? (
          <>
            <DisabledReason disabled={!complete || saving || !connected}>
              <DisabledReason.Target>
                <Button
                  variant="outline"
                  onClick={() => {
                    void save();
                  }}
                >
                  {t('gp.inspect.save')}
                </Button>
              </DisabledReason.Target>
              <DisabledReason.Text>{offlineReason ?? t('gp.inspect.answerAll')}</DisabledReason.Text>
            </DisabledReason>
            {canMarkReady ? (
              <DisabledReason disabled={!connected || !saved}>
                <DisabledReason.Target>
                  <Button
                    onClick={() => {
                      void markReady();
                    }}
                  >
                    {t('gp.inspect.markReady')}
                  </Button>
                </DisabledReason.Target>
                <DisabledReason.Text>{offlineReason ?? t('gp.inspect.saveFirst')}</DisabledReason.Text>
              </DisabledReason>
            ) : null}
          </>
        ) : null}
        {nextAsset === undefined ? null : (
          <Button asChild variant="outline">
            <Link to="/assets/$assetId/inspection" params={{ assetId: nextAsset }} search={{ queue: queue.join(',') }}>
              {t('gp.inspect.next')}
            </Link>
          </Button>
        )}
      </div>
    </div>
  );
}
