import { useAction, useActionAccessories, useCan, useContractUrl, useEvidenceUpload, useRental, useSlice2Commands } from '@gearlivo/sdk/react';
import type { ActionLine } from '@gearlivo/sdk';
import {
  AccessoryChecklist,
  Button,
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
import { UseMyPhone, online, problemText, textOf, toSent, useConnected } from './counter-common.tsx';
import { freshLine, lastFour, lineChecked, reduceLine, serialKey, unresolvedItems } from './counter-state.ts';
import type { LineEvent, LineProgress } from './counter-state.ts';

// GP-013: the counter asks for one stored photo per laptop, which is what the server checks (EVIDENCE_MISSING).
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

export function HandoverFlow({ actionId }: { readonly actionId: string }) {
  const t = useT();
  const home = useHomeCrumb();
  const action = useAction(actionId);
  const accessories = useActionAccessories(actionId);
  const rental = useRental(action.data?.rentalId ?? '');
  const commands = useSlice2Commands();
  const uploader = useEvidenceUpload();
  const connected = useConnected();
  const canWaive = useCan('accessory.waiveAtDispatch');
  const [progress, dispatch] = useReducer(reduceProgress, {});
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [scanResult, setScanResult] = useState<ScanResult | undefined>(undefined);
  const [removedNote, setRemovedNote] = useState<string | undefined>(undefined);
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
  const storedFor = (line: ActionLine): number => detail.evidence.filter((item) => item.rentalLineId === line.rentalLineId && item.step === 'handover' && item.kind === 'photo' && item.status === 'stored').length;
  const unitName = (line: ActionLine): string => line.businessId ?? line.rentalLineId;
  const customer = rental.data?.customerName ?? '';
  const scannedCount = lines.filter((line) => handedOver(line) || lineOf(line.rentalLineId).scan.kind === 'scanned').length;
  const allChecked = open.every((line) => lineChecked(lineOf(line.rentalLineId), requiredFor(line)));
  const offlineReason = connected ? undefined : t('gp.counter.offline');
  const base = { action_id: actionId };

  async function scan(serial: string, manualReason?: 'label_unreadable'): Promise<void> {
    const key = serialKey(serial);
    const target = lines.find((line) => line.serial !== null && serialKey(line.serial) === key);
    const nextWaiting = open.find((line) => lineOf(line.rentalLineId).scan.kind !== 'scanned');
    setRemovedNote(undefined);
    if (target === undefined) {
      setScanResult({ kind: 'mismatch', scanned: serial, expected: nextWaiting?.businessId ?? '' });
      return;
    }
    if (handedOver(target) || lineOf(target.rentalLineId).scan.kind === 'scanned') {
      setScanResult({ kind: 'duplicate', serial: unitName(target) });
      return;
    }
    dispatch({ lineId: target.rentalLineId, event: { kind: 'scanSaving' } });
    const sent = toSent(
      await commands.handover.scanOut(
        { ...base, rental_line_id: target.rentalLineId, serial, method: manualReason === undefined ? 'scan' : 'manual', ...(manualReason === undefined ? {} : { manual_reason: 'label unreadable' as const }), occurred_at: new Date().toISOString() },
        online,
      ),
    );
    if (sent.kind === 'ok') {
      dispatch({ lineId: target.rentalLineId, event: { kind: 'scanned', scanId: textOf(sent.result, 'scan_id') ?? '' } });
      setScanResult({ kind: 'ok', serial: unitName(target) });
      return;
    }
    dispatch({ lineId: target.rentalLineId, event: { kind: 'removed' } });
    if (sent.kind === 'rejected') {
      const expected = sent.problem.extensions?.['expected_business_id'];
      setScanResult(sent.problem.code === 'SERIAL_MISMATCH' ? { kind: 'mismatch', scanned: serial, expected: typeof expected === 'string' ? expected : unitName(target) } : { kind: 'notFound' });
    }
  }

  async function removeScan(line: ActionLine): Promise<void> {
    const current = lineOf(line.rentalLineId);
    if (current.scan.kind !== 'scanned') return;
    const sent = toSent(await commands.handover.removeScan({ ...base, rental_line_id: line.rentalLineId, scan_id: current.scan.scanId }));
    if (sent.kind !== 'ok') return;
    dispatch({ lineId: line.rentalLineId, event: { kind: 'removed' } });
    if (line.recipientId !== null) setSigning((all) => ({ ...all, [line.recipientId ?? '']: unsigned }));
    setRemovedNote(t('gp.counter.removed', { unit: unitName(line) }));
  }

  async function answer(line: ActionLine, name: string, value: 'packed' | 'missing'): Promise<void> {
    const required = requiredFor(line);
    const next = { ...lineOf(line.rentalLineId).answers, [name]: value };
    dispatch({ lineId: line.rentalLineId, event: { kind: 'answered', name, answer: value } });
    if (!required.every((item) => next[item] !== undefined)) return;
    const sent = toSent(await commands.handover.recordAccessories({ ...base, rental_line_id: line.rentalLineId, items: required.map((item) => ({ name: item, answer: next[item] ?? 'packed' })), occurred_at: new Date().toISOString() }, online));
    if (sent.kind === 'ok') dispatch({ lineId: line.rentalLineId, event: { kind: 'recorded' } });
  }

  async function waive(): Promise<void> {
    if (waiving === undefined) return;
    const sent = toSent(await commands.handover.waive({ ...base, rental_line_id: waiving.lineId, item: waiving.name, reason: waiving.reason }, online));
    if (sent.kind !== 'ok') return;
    dispatch({ lineId: waiving.lineId, event: { kind: 'waived', name: waiving.name } });
    setWaiving(undefined);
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
  const completeReason = offlineReason ?? (missingPhotos > 0 ? t('gp.handover.condMissing', { n: missingPhotos }) : !signaturesReady ? t('gp.counter.signFirst') : undefined);
  const ackLines = open.filter((line) => lineOf(line.rentalLineId).ack.kind !== 'done');

  async function complete(): Promise<void> {
    setCompleting(true);
    for (const [key, group] of groups) {
      const entry = signingOf(key);
      for (const line of group.lines) {
        if (lineOf(line.rentalLineId).ack.kind === 'done') continue;
        dispatch({ lineId: line.rentalLineId, event: { kind: 'ack', state: { kind: 'saving' } } });
        const sent = toSent(
          await commands.handover.acknowledgeOnDevice({ ...base, rental_line_id: line.rentalLineId, signer_name: entry.name.trim(), typed_confirmation: true, accept_terms: true, occurred_at: new Date().toISOString() }, online),
        );
        dispatch({
          lineId: line.rentalLineId,
          event: { kind: 'ack', state: sent.kind === 'ok' ? { kind: 'done' } : sent.kind === 'rejected' ? { kind: 'rejected', problem: sent.problem } : { kind: 'idle' } },
        });
      }
    }
    setCompleting(false);
    setStep(3);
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
              .filter((item) => item.rentalLineId === line.rentalLineId && item.step === 'handover')
              .map((item) => ({ id: item.id, alt: t('gp.counter.photoOf', { unit: unitName(line) }), status: item.status }));
            const busy = uploading[line.rentalLineId] ?? 0;
            return (
              <section key={line.id} aria-label={t('gp.counter.photosFor', { unit: unitName(line) })} className="flex flex-col gap-2 rounded-sm border border-border p-2">
                <h2 className="text-label">{t('gp.counter.photosFor', { unit: unitName(line) })}</h2>
                <EvidenceGrid items={items} required={requiredPhotos} />
                <Label htmlFor={`photo-${line.id}`}>{t('gp.counter.chooseFiles')}</Label>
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
                <p className="text-caption text-muted-foreground">{t('gp.counter.termsLine')}</p>
              </section>
            );
          })}
          {open.flatMap((line) => {
            const ack = lineOf(line.rentalLineId).ack;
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
