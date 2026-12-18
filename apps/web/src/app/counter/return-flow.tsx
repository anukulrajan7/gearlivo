import { useAction, useActionAccessories, useRental, useSdk, useSlice2Commands } from '@gearlivo/sdk/react';
import type { ActionLine, Slice2Outcome } from '@gearlivo/sdk';
import { AccessoryChecklist, Button, DiscrepancyList, DisabledReason, LoadingSkeleton, ScanInput, useT } from '@gearlivo/ui-web';
import type { ScanResult } from '@gearlivo/ui-web';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { NotAvailable } from '../not-available.tsx';
import { PageHeader, useHomeCrumb } from '../page-header.tsx';
import { UseMyPhone, problemText, retryOptions, toSent, useConnected } from './counter-common.tsx';
import type { Sent } from './counter-common.tsx';
import { commandKey, serialKey } from './counter-state.ts';
import type { Attempt } from './counter-state.ts';
import type { Problem } from '@gearlivo/contracts';

type Answers = Readonly<Record<string, 'came_back' | 'missing'>>;

// GP-S14, GP-071: scan in each returned laptop (one return.scanIn per laptop, custody back to stock), answer its accessories, then the receipt.
export function ReturnFlow({ actionId }: { readonly actionId: string }) {
  const t = useT();
  const home = useHomeCrumb();
  const action = useAction(actionId);
  const accessories = useActionAccessories(actionId);
  const rental = useRental(action.data?.rentalId ?? '');
  const commands = useSlice2Commands();
  const connected = useConnected();
  const { now } = useSdk();
  const [attempts, setAttempts] = useState<Readonly<Record<string, Attempt>>>({});
  const [notice, setNotice] = useState<string | undefined>(undefined);
  const [refusals, setRefusals] = useState<Readonly<Record<string, string>>>({});
  const [scanned, setScanned] = useState<readonly string[]>([]);
  const [answers, setAnswers] = useState<Readonly<Record<string, Answers>>>({});
  const [result, setResult] = useState<ScanResult | undefined>(undefined);
  const [refusal, setRefusal] = useState<Problem | undefined>(undefined);
  const [sentAccessories, setSentAccessories] = useState<readonly string[]>([]);
  const [receiving, setReceiving] = useState(false);
  const [receipt, setReceipt] = useState(false);

  if (action.loading || accessories.loading) return <LoadingSkeleton shape="line" count={4} />;
  const detail = action.data;
  if (detail === undefined || (detail.type !== 'RETURN' && detail.type !== 'COLLECT')) return <NotAvailable variant="404" />;

  const lines = detail.lines.filter((line) => !line.removed);
  const back = (line: ActionLine): boolean => line.lineStatus === 'returned' || scanned.includes(line.rentalLineId);
  const namesOf = (line: ActionLine): readonly string[] => (accessories.data.get(line.rentalLineId) ?? []).map((item) => item.name);
  const received = lines.filter(back);
  const pending = lines.filter((line) => scanned.includes(line.rentalLineId) && !sentAccessories.includes(line.rentalLineId) && namesOf(line).length > 0);
  const unanswered = pending.some((line) => namesOf(line).some((name) => answers[line.rentalLineId]?.[name] === undefined));
  const unitName = (line: ActionLine): string => line.businessId ?? line.rentalLineId;
  const offlineReason = connected ? undefined : t('gp.counter.offline');

  // CMD-010, GP-065: a command that got no answer keeps its command_id and client time; the retry sends both again. A server answer clears them.
  async function send(key: string, run: (options: ReturnType<typeof retryOptions>, occurredAt: string) => Promise<Slice2Outcome>): Promise<Sent> {
    const prior = attempts[key];
    const occurredAt = prior?.occurredAt ?? new Date(now()).toISOString();
    const sent = toSent(await run(retryOptions(prior?.id), occurredAt));
    if (sent.kind === 'failed' && sent.commandId !== undefined) {
      const attempt = { id: sent.commandId, occurredAt };
      setAttempts((all) => ({ ...all, [key]: attempt }));
    } else if (sent.kind === 'ok' || sent.kind === 'rejected') {
      setAttempts(({ [key]: _settled, ...rest }) => rest);
    }
    return sent;
  }

  async function scan(serial: string, manualReason?: 'label_unreadable'): Promise<void> {
    const key = serialKey(serial);
    const target = lines.find((line) => line.serial !== null && serialKey(line.serial) === key);
    setRefusal(undefined);
    setNotice(undefined);
    if (target === undefined) {
      setResult({ kind: 'mismatch', scanned: serial, expected: lines.find((line) => !back(line))?.businessId ?? '' });
      return;
    }
    if (back(target)) {
      setResult({ kind: 'duplicate', serial: unitName(target) });
      return;
    }
    const method = manualReason === undefined ? 'scan' : 'manual';
    const sent = await send(`${target.rentalLineId}|${commandKey.scan(serial, method)}`, (options, occurredAt) =>
      commands.return.scanIn(
        {
          action_id: actionId,
          rental_line_id: target.rentalLineId,
          serial,
          method,
          ...(manualReason === undefined ? {} : { manual_reason: 'label unreadable' as const }),
          occurred_at: occurredAt,
        },
        options,
      ),
    );
    if (sent.kind === 'ok') {
      setScanned((all) => [...all, target.rentalLineId]);
      setResult({ kind: 'ok', serial: unitName(target) });
    } else if (sent.kind === 'rejected') {
      if (sent.problem.code === 'SERIAL_MISMATCH') setResult({ kind: 'mismatch', scanned: serial, expected: unitName(target) });
      else setRefusal(sent.problem);
    } else if (sent.kind === 'failed') {
      setNotice(t('gp.counter.sendFailed'));
    }
  }

  async function receive(): Promise<void> {
    setReceiving(true);
    setRefusals({});
    let allRecorded = true;
    let stopped = false;
    for (const line of pending) {
      if (stopped) {
        allRecorded = false;
        continue;
      }
      const given = answers[line.rentalLineId] ?? {};
      const items = namesOf(line).map((name) => ({ name, answer: given[name] ?? ('came_back' as const) }));
      const sent = await send(`${line.rentalLineId}|${commandKey.record(items)}`, (options, occurredAt) =>
        commands.return.recordAccessories({ action_id: actionId, rental_line_id: line.rentalLineId, items, occurred_at: occurredAt }, options),
      );
      if (sent.kind === 'ok') {
        setSentAccessories((all) => [...all, line.rentalLineId]);
        continue;
      }
      allRecorded = false;
      if (sent.kind === 'failed') {
        stopped = true;
        setRefusals((all) => ({ ...all, [line.rentalLineId]: `${t('gp.counter.receiveFailed', { unit: unitName(line) })} ${t('gp.counter.sendFailed')}` }));
      } else {
        const text = sent.kind === 'rejected' ? problemText(t, sent.problem) : t('gp.counter.offline');
        setRefusals((all) => ({ ...all, [line.rentalLineId]: t('gp.counter.lineFailed', { unit: unitName(line), reason: text }) }));
      }
    }
    setReceiving(false);
    if (allRecorded) setReceipt(true);
  }

  const recorded = received.filter((line) => sentAccessories.includes(line.rentalLineId) || namesOf(line).length === 0);
  const problems = recorded.flatMap((line) =>
    namesOf(line).flatMap((name) =>
      answers[line.rentalLineId]?.[name] === 'missing' ? [{ id: `${line.id}-${name}`, type: 'accessory_missing' as const, status: 'open', unit: unitName(line), item: name }] : [],
    ),
  );
  const remaining = lines.length - received.length;
  const queueIds = received.flatMap((line) => {
    const id = rental.data?.lines.find((entry) => entry.id === line.rentalLineId)?.assetId;
    return id === undefined ? [] : [id];
  });
  const firstAsset = received[0] === undefined ? undefined : rental.data?.lines.find((line) => line.id === received[0]?.rentalLineId)?.assetId;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader crumbs={[home, { label: t('gp.return.crumb') }]} title={t('gp.return.title', { customer: rental.data?.customerName ?? '' })} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p aria-current="step" className="text-label">
          {t('gp.counter.step', { n: receipt ? 2 : 1, total: 2, name: receipt ? t('gp.counter.stepReceipt') : t('gp.return.stepCheck') })}
        </p>
        <UseMyPhone actionId={actionId} />
      </div>
      {offlineReason === undefined ? null : (
        <p role="status" className="text-body text-muted-foreground">
          {offlineReason}
        </p>
      )}
      {receipt ? (
        <section aria-label={t('gp.counter.stepReceipt')} className="flex flex-col gap-4">
          <p role="status" className="text-label">
            {t('gp.return.receiptPartial', { received: received.length, total: lines.length, remaining })}
          </p>
          <DiscrepancyList items={problems} />
          <div className="flex flex-wrap gap-2">
            {firstAsset === undefined ? null : (
              <Button asChild>
                <Link to="/assets/$assetId/inspection" params={{ assetId: firstAsset }} search={{ queue: queueIds.join(',') }}>
                  {t('gp.return.inspectNow')}
                </Link>
              </Button>
            )}
            <Button asChild variant="outline">
              <Link to="/">{t('gp.counter.backHome')}</Link>
            </Button>
          </div>
        </section>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <section aria-label={t('gp.counter.scanTitle')} className="flex flex-col gap-2">
            <ScanInput
              onScan={(serial, reason) => {
                void scan(serial, reason);
              }}
              {...(result === undefined ? {} : { result })}
              progress={{ scanned: received.length, total: lines.length }}
              disabled={!connected}
              {...(offlineReason === undefined ? {} : { disabledReason: offlineReason })}
            />
            {notice === undefined ? null : (
              <p role="alert" className="text-body text-danger-subtle-foreground">
                {notice}
              </p>
            )}
            {refusal === undefined ? null : (
              <p role="alert" className="text-body text-danger-subtle-foreground">
                {problemText(t, refusal)} {refusal.detail}
              </p>
            )}
          </section>
          <section aria-label={t('gp.counter.laptops')} className="flex flex-col gap-2">
            <h2 className="text-label">{t('gp.counter.laptops')}</h2>
            <ul className="flex flex-col gap-2">
              {lines.map((line) => {
                const names = namesOf(line);
                return (
                  <li key={line.id} className="flex flex-col gap-2 rounded-sm border border-border bg-card p-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span data-latin-only className="font-mono text-mono-sm">
                        {unitName(line)}
                      </span>
                      <span className="text-caption text-muted-foreground">{back(line) ? t('gp.counter.received') : t('gp.counter.stillOut')}</span>
                    </div>
                    {scanned.includes(line.rentalLineId) && names.length > 0 && !sentAccessories.includes(line.rentalLineId) ? (
                      <AccessoryChecklist
                        context="return"
                        items={names.map((name) => {
                          const given = answers[line.rentalLineId]?.[name];
                          return { id: name, name, required: false, ...(given === undefined ? {} : { answer: given === 'came_back' ? ('present' as const) : ('missing' as const) }) };
                        })}
                        onAnswer={(id, value) => {
                          setAnswers((all) => ({ ...all, [line.rentalLineId]: { ...all[line.rentalLineId], [id]: value === 'present' ? 'came_back' : 'missing' } }));
                        }}
                      />
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </section>
          {Object.entries(refusals).map(([lineId, text]) => (
            <p key={lineId} role="alert" className="text-body text-danger-subtle-foreground lg:col-span-2">
              {text}
            </p>
          ))}
          <div className="flex justify-end lg:col-span-2">
            <DisabledReason disabled={offlineReason !== undefined || received.length === 0 || unanswered || receiving}>
              <DisabledReason.Target>
                <Button
                  onClick={() => {
                    void receive();
                  }}
                >
                  {receiving ? t('gp.return.receiving') : t('gp.return.receiveN', { count: received.length })}
                </Button>
              </DisabledReason.Target>
              <DisabledReason.Text>{offlineReason ?? (received.length === 0 ? t('gp.return.scanFirst') : t('gp.return.answerAll'))}</DisabledReason.Text>
            </DisabledReason>
          </div>
        </div>
      )}
    </div>
  );
}
