import { useAction, useActionAccessories, useCan, useContractUrl, useEvidenceUpload, useRental, useSdk, useSlice2Commands } from '@gearlivo/sdk/react';
import { fillTerms, termsTemplateFor } from '@gearlivo/sdk';
import type { ActionLine, RentalDetail } from '@gearlivo/sdk';
import {
  AccessoryChecklist,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DisabledReason,
  EvidenceGrid,
  Input,
  Label,
  LoadingSkeleton,
  ScanInput,
  SignaturePad,
  useT,
} from '@gearlivo/ui-web';
import type { AccessoryAnswer, ScanResult, SignatureMethod } from '@gearlivo/ui-web';
import { Link } from '@tanstack/react-router';
import { useReducer, useState } from 'react';
import { NotAvailable } from '../not-available.tsx';
import { PageHeader, useHomeCrumb } from '../page-header.tsx';
import { UseMyPhone, problemText, sendAttempt, textOf, useConnected } from './counter-common.tsx';
import type { Sent } from './counter-common.tsx';
import { commandKey, freshLine, lastFour, lineChecked, photosAfterScan, reduceLine, serialKey, unresolvedItems } from './counter-state.ts';
import type { LineEvent, LineProgress } from './counter-state.ts';
import { paiseToRupees } from '../money.ts';

// GP-013: the counter asks for one stored photo per laptop, which is what the server checks (EVIDENCE_MISSING).
// The count is fixed at 1 until the photo policy (GP-068) can be read from the organization; then this becomes a read.
// GP-064: needsVideo is not built. When the organization mandates video the screen should say `gp.counter.needsVideo` and block Complete; today the server answers EVIDENCE_MISSING.
export const requiredPhotos = 1;

type Progress = Readonly<Record<string, LineProgress>>;

function reduceProgress(state: Progress, action: { readonly lineId: string; readonly event: LineEvent }): Progress {
  return { ...state, [action.lineId]: reduceLine(state[action.lineId] ?? freshLine, action.event) };
}

interface Signing {
  readonly method: SignatureMethod;
  readonly drawn: boolean;
  readonly name: string;
  readonly confirmed: boolean;
}

const unsigned: Signing = { method: 'typed', drawn: false, name: '', confirmed: false };

// What "Try again" repeats after a command got no answer or was refused.
type Again =
  | { readonly kind: 'scan'; readonly serial: string; readonly manualReason: 'label_unreadable' | undefined }
  | { readonly kind: 'remove'; readonly lineId: string }
  | { readonly kind: 'record'; readonly lineId: string }
  | { readonly kind: 'waive' };

interface Notice {
  readonly text: string;
  readonly again: Again | undefined;
}

export function HandoverFlow({ actionId }: { readonly actionId: string }) {
  const t = useT();
  const home = useHomeCrumb();
  const action = useAction(actionId);
  const accessories = useActionAccessories(actionId);
  const rental = useRental(action.data?.rentalId ?? '');
  const commands = useSlice2Commands();
  const uploader = useEvidenceUpload();
  const connected = useConnected();
  const { now } = useSdk();
  const canWaive = useCan('accessory.waiveAtDispatch');
  const [progress, dispatch] = useReducer(reduceProgress, {});
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [scanResult, setScanResult] = useState<ScanResult | undefined>(undefined);
  const [removedNote, setRemovedNote] = useState<string | undefined>(undefined);
  const [notice, setNotice] = useState<Notice | undefined>(undefined);
  const [signing, setSigning] = useState<Readonly<Record<string, Signing>>>({});
  const [waiving, setWaiving] = useState<{ readonly lineId: string; readonly name: string; readonly reason: string } | undefined>(undefined);
  const [uploading, setUploading] = useState<Readonly<Record<string, number>>>({});
  const [uploadError, setUploadError] = useState<string | undefined>(undefined);
  const [completing, setCompleting] = useState(false);

  if (action.loading || accessories.loading) return <LoadingSkeleton shape="line" count={4} />;
  const detail = action.data;
  if (detail?.type !== 'DELIVER') return <NotAvailable variant="404" />;

  const lines = detail.lines.filter((line) => !line.removed);
  const lineOf = (id: string): LineProgress => progress[id] ?? freshLine;
  const handedOver = (line: ActionLine): boolean => line.lineStatus === 'out' || line.lineStatus === 'returned';
  const open = lines.filter((line) => !handedOver(line));
  const requiredFor = (line: ActionLine): readonly string[] => (accessories.data.get(line.rentalLineId) ?? []).map((item) => item.name);
  const scanAtOf = (line: ActionLine): string | undefined => {
    const scan = lineOf(line.rentalLineId).scan;
    return scan.kind === 'scanned' ? scan.at : undefined;
  };
  const photosOf = (line: ActionLine) => detail.evidence.filter((item) => item.rentalLineId === line.rentalLineId && item.step === 'handover' && item.kind === 'photo');
  const storedFor = (line: ActionLine): number => photosAfterScan(photosOf(line), scanAtOf(line));
  const staleFor = (line: ActionLine): number => photosOf(line).filter((item) => item.status === 'stored').length - storedFor(line);
  const unitName = (line: ActionLine): string => line.businessId ?? line.rentalLineId;
  const customer = rental.data?.customerName ?? '';
  const scannedCount = lines.filter((line) => handedOver(line) || lineOf(line.rentalLineId).scan.kind === 'scanned').length;
  const allChecked = open.every((line) => lineChecked(lineOf(line.rentalLineId), requiredFor(line)));
  const offlineReason = connected ? undefined : t('gp.counter.offline');
  const base = { action_id: actionId };
  const stamp = (): string => new Date(now()).toISOString();

  async function send(lineId: string, key: string, run: Parameters<typeof sendAttempt>[2]): Promise<Sent> {
    const { sent, attempt } = await sendAttempt(lineOf(lineId).commandIds[key], stamp(), run);
    dispatch({ lineId, event: attempt === undefined ? { kind: 'idSettled', key } : { kind: 'idKept', key, attempt } });
    return sent;
  }

  function failure(sent: Sent, again: Again): void {
    if (sent.kind === 'rejected') setNotice({ text: problemText(t, sent.problem), again: undefined });
    else if (sent.kind === 'failed') setNotice({ text: t('gp.counter.sendFailed'), again });
    else if (sent.kind === 'refused-repeat') setNotice({ text: t('gp.counter.refusedRepeat'), again });
  }

  async function scan(serial: string, manualReason?: 'label_unreadable'): Promise<void> {
    const key = serialKey(serial);
    const target = lines.find((line) => line.serial !== null && serialKey(line.serial) === key);
    const nextWaiting = open.find((line) => lineOf(line.rentalLineId).scan.kind !== 'scanned');
    setRemovedNote(undefined);
    setNotice(undefined);
    if (target === undefined) {
      setScanResult({ kind: 'mismatch', scanned: serial, expected: nextWaiting?.businessId ?? '' });
      return;
    }
    if (handedOver(target) || lineOf(target.rentalLineId).scan.kind === 'scanned') {
      setScanResult({ kind: 'duplicate', serial: unitName(target) });
      return;
    }
    const method = manualReason === undefined ? 'scan' : 'manual';
    dispatch({ lineId: target.rentalLineId, event: { kind: 'scanSaving' } });
    let occurredAt = '';
    const sent = await send(target.rentalLineId, commandKey.scan(serial, method), (options, at) => {
      occurredAt = at;
      return commands.handover.scanOut(
        { ...base, rental_line_id: target.rentalLineId, serial, method, ...(manualReason === undefined ? {} : { manual_reason: 'label unreadable' as const }), occurred_at: at },
        options,
      );
    });
    if (sent.kind === 'ok') {
      dispatch({ lineId: target.rentalLineId, event: { kind: 'scanned', scanId: textOf(sent.result, 'scan_id') ?? '', at: sent.result['already_scanned'] === true ? undefined : occurredAt } });
      setScanResult({ kind: 'ok', serial: unitName(target) });
      return;
    }
    dispatch({ lineId: target.rentalLineId, event: sent.kind === 'rejected' ? { kind: 'removed' } : { kind: 'scanFailed' } });
    if (sent.kind === 'rejected' && sent.problem.code === 'SERIAL_MISMATCH') {
      const expected = sent.problem.extensions?.['expected_business_id'];
      setScanResult({ kind: 'mismatch', scanned: serial, expected: typeof expected === 'string' ? expected : unitName(target) });
      return;
    }
    failure(sent, { kind: 'scan', serial, manualReason });
  }

  async function removeScan(line: ActionLine): Promise<void> {
    const current = lineOf(line.rentalLineId);
    if (current.scan.kind !== 'scanned') return;
    const scanId = current.scan.scanId;
    setNotice(undefined);
    const sent = await send(line.rentalLineId, commandKey.remove(scanId), (options) => commands.handover.removeScan({ ...base, rental_line_id: line.rentalLineId, scan_id: scanId }, options));
    if (sent.kind !== 'ok') {
      failure(sent, { kind: 'remove', lineId: line.rentalLineId });
      return;
    }
    dispatch({ lineId: line.rentalLineId, event: { kind: 'removed' } });
    if (line.recipientId !== null) setSigning((all) => ({ ...all, [line.recipientId ?? '']: unsigned }));
    setRemovedNote(t('gp.counter.removed', { unit: unitName(line) }));
  }

  async function record(line: ActionLine, answers: Readonly<Record<string, 'packed' | 'missing'>>): Promise<void> {
    const items = requiredFor(line).map((item) => ({ name: item, answer: answers[item] ?? ('packed' as const) }));
    const sent = await send(line.rentalLineId, commandKey.record(items), (options, at) => commands.handover.recordAccessories({ ...base, rental_line_id: line.rentalLineId, items, occurred_at: at }, options));
    if (sent.kind === 'ok') dispatch({ lineId: line.rentalLineId, event: { kind: 'recorded' } });
    else failure(sent, { kind: 'record', lineId: line.rentalLineId });
  }

  async function answer(line: ActionLine, name: string, value: 'packed' | 'missing'): Promise<void> {
    const next = { ...lineOf(line.rentalLineId).answers, [name]: value };
    dispatch({ lineId: line.rentalLineId, event: { kind: 'answered', name, answer: value } });
    setNotice(undefined);
    if (!requiredFor(line).every((item) => next[item] !== undefined)) return;
    await record(line, next);
  }

  async function waive(): Promise<void> {
    if (waiving === undefined) return;
    const target = waiving;
    setNotice(undefined);
    const sent = await send(target.lineId, commandKey.waive(target.name, target.reason), (options) => commands.handover.waive({ ...base, rental_line_id: target.lineId, item: target.name, reason: target.reason }, options));
    if (sent.kind !== 'ok') {
      failure(sent, { kind: 'waive' });
      return;
    }
    dispatch({ lineId: target.lineId, event: { kind: 'waived', name: target.name } });
    setWaiving(undefined);
  }

  function again(what: Again): void {
    setNotice(undefined);
    if (what.kind === 'scan') void scan(what.serial, what.manualReason);
    else if (what.kind === 'waive') void waive();
    else {
      const line = lines.find((entry) => entry.rentalLineId === what.lineId);
      if (line === undefined) return;
      if (what.kind === 'remove') void removeScan(line);
      else void record(line, lineOf(line.rentalLineId).answers);
    }
  }

  async function addPhotos(line: ActionLine, files: FileList | null): Promise<void> {
    if (files === null || rental.data === undefined) return;
    setUploadError(undefined);
    setUploading((all) => ({ ...all, [line.rentalLineId]: (all[line.rentalLineId] ?? 0) + files.length }));
    for (const file of Array.from(files)) {
      const outcome = await uploader.upload(file, { step: 'handover', rentalId: rental.data.id, rentalLineId: line.rentalLineId, actionId });
      if (outcome.kind === 'unsupported-type' || outcome.kind === 'too-large') setUploadError(t('gp.counter.photoRejected'));
      else if (outcome.kind !== 'uploaded') setUploadError(t('gp.counter.uploadFailed'));
      setUploading((all) => ({ ...all, [line.rentalLineId]: Math.max(0, (all[line.rentalLineId] ?? 1) - 1) }));
    }
  }

  const groups = new Map<string, { readonly name: string; readonly lines: ActionLine[] }>();
  for (const line of open) {
    const key = line.recipientId ?? line.rentalLineId;
    const group = groups.get(key) ?? { name: line.recipientName ?? '', lines: [] };
    group.lines.push(line);
    groups.set(key, group);
  }
  const signingOf = (key: string): Signing => signing[key] ?? unsigned;
  const signaturesReady = [...groups.keys()].every((key) => {
    const entry = signingOf(key);
    return entry.method === 'typed' && entry.name.trim() !== '' && entry.confirmed;
  });
  const missingPhotos = open.reduce((total, line) => total + Math.max(0, requiredPhotos - storedFor(line)), 0);
  // GP-016, RNT-09: the first acknowledgement of a rental accepts its terms. A line out, a handed-over line of this action or an acknowledgement made on this screen means the terms are already accepted.
  const termsAccepted =
    lines.some(handedOver) || (rental.data?.lines.some((line) => line.dispatchedAt !== null || line.status === 'out' || line.status === 'returned') ?? false) || Object.values(progress).some((line) => line.ack.kind === 'done');
  const termsVersion = rental.data?.termsVersion ?? undefined;
  const termsBlocked = !termsAccepted && termsVersion === undefined;
  const completeReason =
    offlineReason ?? (missingPhotos > 0 ? t('gp.handover.condMissing', { n: missingPhotos }) : termsBlocked ? t('gp.counter.termsUnknown') : !signaturesReady ? t('gp.counter.signFirst') : undefined);
  const ackLines = open.filter((line) => lineOf(line.rentalLineId).ack.kind !== 'done');

  async function complete(): Promise<void> {
    setCompleting(true);
    let accepted = termsAccepted;
    let stopped = false;
    for (const [key, group] of groups) {
      const entry = signingOf(key);
      const signer = entry.name.trim();
      for (const line of group.lines) {
        if (stopped || lineOf(line.rentalLineId).ack.kind === 'done') continue;
        const acceptTerms = !accepted && entry.confirmed;
        dispatch({ lineId: line.rentalLineId, event: { kind: 'ack', state: { kind: 'saving' } } });
        const sent = await send(line.rentalLineId, commandKey.ack(signer, acceptTerms), (options, at) =>
          commands.handover.acknowledgeOnDevice(
            { ...base, rental_line_id: line.rentalLineId, signer_name: signer, typed_confirmation: true, ...(acceptTerms ? { accept_terms: true as const } : {}), occurred_at: at },
            options,
          ),
        );
        if (sent.kind === 'ok') accepted = true;
        if (sent.kind === 'failed' || sent.kind === 'refused-repeat') stopped = true;
        dispatch({
          lineId: line.rentalLineId,
          event: {
            kind: 'ack',
            state:
              sent.kind === 'ok'
                ? { kind: 'done' }
                : sent.kind === 'rejected'
                  ? { kind: 'rejected', problem: sent.problem }
                  : sent.kind === 'failed' || sent.kind === 'refused-repeat'
                    ? { kind: sent.kind }
                    : { kind: 'idle' },
          },
        });
      }
    }
    setCompleting(false);
    if (!stopped) setStep(3);
  }

  const stepNames = [t('gp.counter.stepUnits'), t('gp.counter.stepProof'), t('gp.counter.stepReceipt')];
  const doneLines = lines.filter((line) => handedOver(line) || lineOf(line.rentalLineId).ack.kind === 'done');
  const failedLines = lines.filter((line) => lineOf(line.rentalLineId).ack.kind === 'rejected');

  return (
    <div className="flex flex-col gap-4">
      <PageHeader crumbs={[home, { label: t('gp.counter.crumb') }]} title={t('gp.counter.title', { customer })} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p aria-current="step" className="text-label">
          {t('gp.counter.step', { n: step, total: 3, name: stepNames[step - 1] ?? '' })}
        </p>
        <UseMyPhone actionId={actionId} />
      </div>
      {offlineReason === undefined ? null : (
        <p role="status" className="text-body text-muted-foreground">
          {offlineReason}
        </p>
      )}
      {step === 1 ? <p className="text-caption text-muted-foreground">{t('gp.counter.preflight', { required: requiredPhotos })}</p> : null}

      {step === 1 ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <section aria-label={t('gp.counter.scanTitle')} className="flex flex-col gap-2">
            <ScanInput
              onScan={(serial, reason) => {
                void scan(serial, reason);
              }}
              {...(scanResult === undefined ? {} : { result: scanResult })}
              progress={{ scanned: scannedCount, total: lines.length }}
              disabled={!connected}
              {...(offlineReason === undefined ? {} : { disabledReason: offlineReason })}
            />
            {removedNote === undefined ? null : (
              <p role="status" className="text-caption">
                {removedNote}
              </p>
            )}
            {notice === undefined ? null : (
              <div role="alert" className="flex flex-wrap items-center gap-2 text-body text-danger-subtle-foreground">
                <p>{notice.text}</p>
                {notice.again === undefined ? null : (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      if (notice.again !== undefined) again(notice.again);
                    }}
                  >
                    {t('gp.counter.retry')}
                  </Button>
                )}
              </div>
            )}
          </section>
          <section aria-label={t('gp.counter.laptops')} className="flex flex-col gap-2">
            <h2 className="text-label">{t('gp.counter.laptops')}</h2>
            <ul className="flex flex-col gap-2">
              {lines.map((line) => {
                const current = lineOf(line.rentalLineId);
                const done = handedOver(line);
                const names = requiredFor(line);
                return (
                  <li key={line.id} className="flex flex-col gap-2 rounded-sm border border-border bg-card p-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span data-latin-only className="font-mono text-mono-sm">
                        {unitName(line)}
                      </span>
                      <span className="text-body">{line.recipientName}</span>
                      <span className="text-caption text-muted-foreground">
                        {done ? t('gp.counter.handedOver') : current.scan.kind === 'scanned' ? t('gp.counter.scanned') : t('gp.counter.waiting')}
                      </span>
                      {current.scan.kind === 'scanned' && !done ? (
                        <Button
                          variant="link"
                          size="sm"
                          disabled={!connected || completing}
                          aria-label={t('gp.counter.removeFor', { unit: unitName(line) })}
                          onClick={() => {
                            void removeScan(line);
                          }}
                        >
                          {t('gp.counter.remove')}
                        </Button>
                      ) : null}
                    </div>
                    {current.scan.kind === 'scanned' && !done && names.length > 0 ? (
                      <AccessoryChecklist
                        context="handover"
                        offline={!connected}
                        canWaive={canWaive}
                        items={names.map((name) => ({
                          id: name,
                          name,
                          required: true,
                          ...(current.answers[name] === undefined ? {} : { answer: current.answers[name] === 'packed' ? ('present' as const) : ('missing' as const) }),
                          ...(current.waived.includes(name) ? { waived: true } : {}),
                        }))}
                        onAnswer={(id, value: AccessoryAnswer) => {
                          void answer(line, id, value === 'present' ? 'packed' : 'missing');
                        }}
                        onWaive={(id) => {
                          setWaiving({ lineId: line.rentalLineId, name: id, reason: '' });
                        }}
                      />
                    ) : null}
                    {waiving?.lineId === line.rentalLineId ? (
                      <div className="flex flex-col gap-2">
                        <Label htmlFor={`waive-${line.id}`}>{t('gp.handover.accWaiveReason', { item: waiving.name })}</Label>
                        <Input
                          id={`waive-${line.id}`}
                          value={waiving.reason}
                          onChange={(event) => {
                            setWaiving({ ...waiving, reason: event.target.value });
                          }}
                        />
                        <div>
                          <Button
                            size="sm"
                            disabled={waiving.reason.trim().length < 10}
                            onClick={() => {
                              void waive();
                            }}
                          >
                            {t('gp.counter.waiveConfirm')}
                          </Button>
                        </div>
                      </div>
                    ) : null}
                    {current.scan.kind === 'scanned' && unresolvedItems(current, names).length > 0 && !canWaive ? <p className="text-caption">{t('gp.handover.accWaiveNeeds')}</p> : null}
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      ) : null}

      {step === 2 ? (
        <div className="flex flex-col gap-4">
          {uploadError === undefined ? null : (
            <p role="alert" className="text-body text-danger-subtle-foreground">
              {uploadError}
            </p>
          )}
          {open.map((line) => {
            const items = detail.evidence
              .filter((item) => item.rentalLineId === line.rentalLineId && item.step === 'handover' && (item.status !== 'stored' || photosAfterScan([item], scanAtOf(line)) === 1))
              .map((item) => ({ id: item.id, alt: t('gp.counter.photoOf', { unit: unitName(line) }), status: item.status }));
            const busy = uploading[line.rentalLineId] ?? 0;
            return (
              <section key={line.id} aria-label={t('gp.counter.photosFor', { unit: unitName(line) })} className="flex flex-col gap-2 rounded-sm border border-border p-2">
                <h2 className="text-label">{t('gp.counter.photosFor', { unit: unitName(line) })}</h2>
                <EvidenceGrid items={items} required={requiredPhotos} label={t('gp.counter.gridLabel', { unit: unitName(line) })} />
                {staleFor(line) > 0 ? (
                  <p className="text-caption text-muted-foreground">{t('gp.counter.photosStale', { count: staleFor(line) })}</p>
                ) : null}
                <Label htmlFor={`photo-${line.id}`}>{t('gp.counter.chooseFiles')}</Label>
                {/* The accept list is a convenience. The browser only reports a MIME type, so the SDK checks that and the server decides what a stored photo is (EVD-010). */}
                <input
                  id={`photo-${line.id}`}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/heic"
                  multiple
                  disabled={!connected}
                  onChange={(event) => {
                    void addPhotos(line, event.target.files);
                    event.target.value = '';
                  }}
                />
                {busy > 0 ? (
                  <p role="status" className="text-caption">
                    {t('gp.counter.uploading')}
                  </p>
                ) : null}
              </section>
            );
          })}
          {[...groups].map(([key, group]) => {
            const entry = signingOf(key);
            return (
              <section key={key} aria-label={t('gp.counter.ackCardTitle', { name: group.name })} className="flex flex-col gap-2 rounded-sm border border-border p-2">
                <h2 className="text-label">{t('gp.counter.ackCardTitle', { name: group.name })}</h2>
                <ul className="flex flex-col gap-2">
                  {group.lines.map((line) => (
                    <li key={line.id} className="text-body">
                      {`${unitName(line)} ${line.modelName ?? ''} · ${requiredFor(line).join(', ')}`}
                    </li>
                  ))}
                </ul>
                <SignaturePad
                  method={entry.method}
                  onMethodChange={(method) => {
                    setSigning((all) => ({ ...all, [key]: { ...entry, method } }));
                  }}
                  drawn={entry.drawn}
                  onDrawnChange={(url) => {
                    setSigning((all) => ({ ...all, [key]: { ...entry, drawn: url !== undefined } }));
                  }}
                  name={entry.name}
                  onNameChange={(name) => {
                    setSigning((all) => ({ ...all, [key]: { ...entry, name } }));
                  }}
                  confirmed={entry.confirmed}
                  onConfirmedChange={(confirmed) => {
                    setSigning((all) => ({ ...all, [key]: { ...entry, confirmed } }));
                  }}
                />
                {entry.method === 'draw' ? <p className="text-caption text-muted-foreground">{t('gp.counter.drawnNeedsUpload')}</p> : null}
                <TermsLine version={termsVersion} accepts={!termsAccepted} rental={rental.data} lineCount={group.lines.length} />
              </section>
            );
          })}
          {open.flatMap((line) => {
            const ack = lineOf(line.rentalLineId).ack;
            if (ack.kind === 'failed') {
              return [
                <p key={line.id} role="alert" className="text-body text-danger-subtle-foreground">
                  {`${t('gp.counter.receiveFailed', { unit: unitName(line) })} ${t('gp.counter.sendFailed')}`}
                </p>,
              ];
            }
            if (ack.kind === 'refused-repeat') {
              return [
                <p key={line.id} role="alert" className="text-body text-danger-subtle-foreground">
                  {t('gp.counter.lineRefusedRepeat', { unit: unitName(line) })}
                </p>,
              ];
            }
            return ack.kind === 'rejected'
              ? [
                  <p key={line.id} role="alert" className="text-body text-danger-subtle-foreground">
                    {t('gp.counter.lineFailed', { unit: unitName(line), reason: problemText(t, ack.problem) })}
                  </p>,
                ]
              : [];
          })}
        </div>
      ) : null}

      {step === 3 ? (
        <section aria-label={t('gp.counter.stepReceipt')} className="flex flex-col gap-2">
          <p role="status" className="text-label">
            {t('gp.counter.receiptSummary', { done: doneLines.length, notAccepted: failedLines.length })}
          </p>
          <ul className="flex flex-col gap-2">
            {lines.map((line) => {
              const ack = lineOf(line.rentalLineId).ack;
              return (
                <li key={line.id} className="flex flex-wrap items-center gap-2 rounded-sm border border-border p-2">
                  <span data-latin-only className="font-mono text-mono-sm">{`${unitName(line)} …${lastFour(line.serial)}`}</span>
                  <span>{line.recipientName}</span>
                  <span>{t('gp.receipt.photos', { count: storedFor(line) })}</span>
                  {ack.kind === 'rejected' ? (
                    <>
                      <span role="alert">{t('gp.counter.lineFailed', { unit: unitName(line), reason: problemText(t, ack.problem) })}</span>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setStep(2);
                        }}
                      >
                        {t('gp.counter.review')}
                      </Button>
                    </>
                  ) : ack.kind === 'failed' ? (
                    <span role="alert">{`${t('gp.counter.receiveFailed', { unit: unitName(line) })} ${t('gp.counter.sendFailed')}`}</span>
                  ) : ack.kind === 'refused-repeat' ? (
                    <span role="alert">{t('gp.counter.lineRefusedRepeat', { unit: unitName(line) })}</span>
                  ) : handedOver(line) || ack.kind === 'done' ? (
                    <span>{t('gp.counter.handedOver')}</span>
                  ) : null}
                </li>
              );
            })}
          </ul>
          {doneLines.length > 0 && detail.rentalId !== null ? <ContractState rentalId={detail.rentalId} /> : null}
          <div>
            <Button asChild>
              <Link to="/">{t('gp.counter.backHome')}</Link>
            </Button>
          </div>
        </section>
      ) : null}

      {step !== 3 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
          {step === 2 ? (
            <Button
              variant="outline"
              onClick={() => {
                setStep(1);
              }}
            >
              {t('gp.counter.back')}
            </Button>
          ) : (
            <span />
          )}
          {step === 1 ? (
            <DisabledReason disabled={!allChecked || !connected}>
              <DisabledReason.Target>
                <Button
                  onClick={() => {
                    setStep(2);
                  }}
                >
                  {t('gp.counter.next')}
                </Button>
              </DisabledReason.Target>
              <DisabledReason.Text>{offlineReason ?? t('gp.counter.nextBlocked')}</DisabledReason.Text>
            </DisabledReason>
          ) : (
            <DisabledReason disabled={completeReason !== undefined || completing || ackLines.length === 0}>
              <DisabledReason.Target>
                <Button
                  onClick={() => {
                    void complete();
                  }}
                >
                  {completing ? t('gp.counter.completing') : t('gp.counter.completeN', { count: ackLines.length })}
                </Button>
              </DisabledReason.Target>
              <DisabledReason.Text>{completeReason ?? ''}</DisabledReason.Text>
            </DisabledReason>
          )}
        </div>
      ) : null}
    </div>
  );
}

const noTemplateValues = { org_name: '', customer_name: '', start_on: '', end_on: '', deposit: '', line_count: '' } as const;

// GP-016, RNT-09: the terms version is on screen beside every acknowledgement, with the text one tap away. The text is the platform template filled from the rental; the contract shows the final figures.
function TermsLine({ version, accepts, rental, lineCount }: { readonly version: string | undefined; readonly accepts: boolean; readonly rental: RentalDetail | undefined; readonly lineCount: number }) {
  const t = useT();
  if (version === undefined) return null;
  const template = termsTemplateFor(version);
  const deposit = rental?.lines.reduce<number | undefined>((total, line) => (line.expectedDepositPaise === null || total === undefined ? undefined : total + line.expectedDepositPaise), 0);
  const values = {
    ...noTemplateValues,
    org_name: t('gp.counter.termsLessor'),
    customer_name: rental?.customerName ?? '',
    start_on: rental?.startOn ?? '',
    end_on: rental?.endOn ?? '',
    deposit: deposit === undefined ? '' : `Rs ${paiseToRupees(deposit)}`,
    line_count: String(rental?.lines.length ?? lineCount),
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-caption text-muted-foreground">{t('gp.ack.terms', { version })}</p>
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="link" size="sm">
              {t('gp.ack.readTerms')}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t('gp.counter.termsDialogTitle', { version })}</DialogTitle>
              <DialogDescription>{template === undefined ? t('gp.counter.termsUnavailable') : template.title}</DialogDescription>
            </DialogHeader>
            {template === undefined ? null : (
              <div className="flex max-h-96 flex-col gap-2 overflow-y-auto">
                {template.clauses.map((clause) => (
                  <section key={clause.heading}>
                    <h3 className="text-label">{clause.heading}</h3>
                    <p className="text-body">{fillTerms(clause.body, values)}</p>
                  </section>
                ))}
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
      {accepts ? <p className="text-caption text-muted-foreground">{t('gp.counter.termsLine')}</p> : null}
    </div>
  );
}

function ContractState({ rentalId }: { readonly rentalId: string }) {
  const t = useT();
  const contract = useContractUrl(rentalId);
  const result = contract.result;
  if (result?.kind === 'ok') {
    return (
      <a href={result.data.url} className="text-link underline">
        {t('gp.contract.download')}
      </a>
    );
  }
  return (
    <p role="status" className="text-caption text-muted-foreground">
      {t('gp.counter.contractPreparing')}
    </p>
  );
}
