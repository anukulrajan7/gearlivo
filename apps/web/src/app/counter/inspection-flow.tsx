import { assetDetailQuery, selectAssetDetail } from '@gearlivo/sdk';
import { useAssetEvidence, useCan, useCommand, useEvidenceUpload, useInspection, useQuery, useSession, useSlice2Commands } from '@gearlivo/sdk/react';
import type { Problem } from '@gearlivo/contracts';
import { Button, DisabledReason, EvidenceGrid, InspectionChecklist, Label, LoadingSkeleton, StateBadge, inspectionCheckKeys, useT } from '@gearlivo/ui-web';
import type { CheckResult, InspectionCheckKey, InspectionFindingType, InspectionGrade } from '@gearlivo/ui-web';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { NotAvailable } from '../not-available.tsx';
import { assetGroup } from '../state-groups.ts';
import { PageHeader, useHomeCrumb } from '../page-header.tsx';
import { online, problemText, textOf, toSent, useConnected } from './counter-common.tsx';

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

  async function ensureAction(): Promise<string | undefined> {
    if (view?.actionId !== undefined && view.actionState === 'executing') return view.actionId;
    const userId = session.userId;
    if (userId === undefined) return undefined;
    const proposed = await propose.submit({ type: 'INSPECT', asset_id: assetId, reason_code: 'post_return', assignee_id: userId, due_at: new Date(Date.now() + 3_600_000).toISOString() }, online);
    if (proposed.kind !== 'committed') return undefined;
    const id = textOf(proposed.result ?? {}, 'action_id');
    const version = proposed.result?.['row_version'];
    if (id === undefined || typeof version !== 'number') return undefined;
    const started = await start.submit({ action_id: id, expected_version: version }, online);
    return started.kind === 'committed' ? id : undefined;
  }

  async function save(): Promise<void> {
    if (grade === undefined) return;
    setSaving(true);
    setFailure(undefined);
    const actionId = await ensureAction();
    if (actionId === undefined) {
      setSaving(false);
      setFailure(t('gp.inspect.startFailed'));
      return;
    }
    const sent = toSent(
      await commands.inspection.record({
        action_id: actionId,
        checks: inspectionCheckKeys.map((key) => ({ key, result: results[key] ?? 'pass' })),
        grade,
        findings: failed.flatMap((key) => {
          const type = findings[key];
          return type === undefined ? [] : [{ check_key: key, type }];
        }),
        outcome: passed ? 'ready' : 'needs_repair',
        occurred_at: new Date().toISOString(),
      }, online),
    );
    setSaving(false);
    if (sent.kind === 'ok') setSaved(true);
    else setFailure(sent.kind === 'rejected' ? problemText(t, sent.problem) : t('gp.counter.offline'));
  }

  async function markReady(): Promise<void> {
    setMarkError(undefined);
    setBlockers([]);
    const sent = toSent(await commands.inspection.markReady({ asset_id: assetId }));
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
          <section aria-label={t('gp.evidence.title')} className="flex flex-col gap-2">
            {uploadError === undefined ? null : (
              <p role="alert" className="text-body text-danger-subtle-foreground">
                {uploadError}
              </p>
            )}
            <EvidenceGrid items={photos.data.map((item) => ({ id: item.id, alt: t('gp.counter.photoOf', { unit: unitLabel }), status: item.status }))} />
            <Label htmlFor="inspection-photos">{t('gp.counter.chooseFiles')}</Label>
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
          </section>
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
            <Link to="/inspection/$assetId" params={{ assetId: nextAsset }} search={{ queue: queue.join(',') }}>
              {t('gp.inspect.next')}
            </Link>
          </Button>
        )}
      </div>
    </div>
  );
}
