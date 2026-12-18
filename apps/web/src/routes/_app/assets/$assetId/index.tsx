import {
  assetCostQuery,
  assetDetailQuery,
  assetHistoryQuery,
  selectAssetActions,
  selectAssetDetail,
  selectAssetHistory,
  selectPurchaseCost,
  specAttributesFor,
} from '@gearlivo/sdk';
import type { AssetDetail, AssetHistoryEntry, Category } from '@gearlivo/sdk';
import { useCan, useQuery, useSdk } from '@gearlivo/sdk/react';
import { ActionTimeline, Button, DetailLayout, DisabledReason, LoadingSkeleton, MoneyAmount, OrgDate, PrimaryActionBar, RecordHeader, StateBadge, useT, useUi } from '@gearlivo/ui-web';
import type { TimelineEvent } from '@gearlivo/ui-web';
import { Link, createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import type { ReactElement } from 'react';
import { custodyKey, custodyNounKey } from '../../../../app/custody.ts';
import { ActionsPanel } from '../../../../app/actions/actions-panel.tsx';
import { Freshness } from '../../../../app/freshness.tsx';
import { requireCanSee } from '../../../../app/guards.ts';
import { FoundDialog, LostDialog, RetireDialog, retireReasonKey } from '../../../../app/lifecycle-dialogs.tsx';
import { NotAvailable } from '../../../../app/not-available.tsx';
import { PageCrumbs, useHomeCrumb } from '../../../../app/page-header.tsx';
import { isoDayIn, useOrgDateText } from '../../../../app/org-date.ts';
import { assetGroup, gradeGroup } from '../../../../app/state-groups.ts';
import { useAction } from '../../../../app/use-action.ts';
import { useCommandGate } from '../../../../app/use-command-gate.ts';

export const Route = createFileRoute('/_app/assets/$assetId/')({
  beforeLoad: ({ context }) => {
    requireCanSee(context, 'asset.read');
  },
  loader: async ({ context }) => {
    await context.i18n.enterRoute(['cat', 'cmd', 'sa']);
  },
  component: AssetDetailPage,
});

type DialogKind = 'retire' | 'lost' | 'found';

function Reasoned({ reason, children }: { readonly reason: string | undefined; readonly children: ReactElement }) {
  return (
    <DisabledReason variant="summary" disabled={reason !== undefined}>
      <DisabledReason.Target>{children}</DisabledReason.Target>
      <DisabledReason.Text>{reason ?? ''}</DisabledReason.Text>
    </DisabledReason>
  );
}

const lifecycleNotices: Readonly<Record<DialogKind, string>> = { retire: 'cat.lifecycle.retired', lost: 'cat.lifecycle.lost', found: 'cat.lifecycle.found' };

function historySummary(entry: AssetHistoryEntry, t: ReturnType<typeof useT>): string {
  switch (entry.kind) {
    case 'created':
      return t('cat.history.created');
    case 'updated':
      return t('cat.history.updated');
    case 'label':
      return t('cat.history.label');
    case 'stateChanged':
      return t('cat.history.stateChanged', { from: t(`common.state.asset.${entry.from}`), to: t(`common.state.asset.${entry.to}`) });
    case 'moved': {
      const key = custodyNounKey(entry.to);
      return t('cat.history.moved', { to: key === undefined ? '' : t(key) });
    }
  }
}

// CAT-S02: state, where it is, next step, financial, then history (CAT-034, CTT-035). Everything is read from the replica.
function AssetDetailPage() {
  const t = useT();
  const sdk = useSdk();
  const { orgTimeZone } = useUi();
  const dateText = useOrgDateText();
  const home = useHomeCrumb();
  const { assetId } = Route.useParams();
  const asset = useQuery(assetDetailQuery(assetId), selectAssetDetail);
  const history = useQuery(assetHistoryQuery(assetId), selectAssetHistory);
  const cost = useQuery(assetCostQuery(assetId), selectPurchaseCost);
  const canCost = useCan('asset.cost.read');
  const canUpdate = useCan('asset.update');
  const canRetire = useCan('asset.retire');
  const canLose = useCan('asset.markLost');
  const canFind = useCan('asset.markFound');
  const update = useAction('asset.update');
  const retire = useAction('asset.retire');
  const lose = useAction('asset.markLost');
  const find = useAction('asset.markFound');
  const updateGate = useCommandGate(update.handle, 'asset.update');
  const retireGate = useCommandGate(retire.handle, 'asset.retire');
  const loseGate = useCommandGate(lose.handle, 'asset.markLost');
  const findGate = useCommandGate(find.handle, 'asset.markFound');
  const [dialog, setDialog] = useState<DialogKind | undefined>(undefined);
  const [done, setDone] = useState<DialogKind | undefined>(undefined);

  if (asset.loading || history.loading) {
    return (
      <DetailLayout variant="stacked">
        <DetailLayout.Header>
          <LoadingSkeleton shape="line" count={3} />
        </DetailLayout.Header>
      </DetailLayout>
    );
  }
  const unit = asset.data;
  if (unit === undefined) return <NotAvailable variant="404" />;

  const actions = selectAssetActions(unit.state);
  const actionOf: Readonly<Record<DialogKind, ReturnType<typeof useAction>>> = { retire, lost: lose, found: find };
  const saving = retire.saving || lose.saving || find.saving;
  const finished = done !== undefined && actionOf[done].handle.state?.status === 'synced' ? done : undefined;
  const modelTitle = [unit.make, unit.modelName].filter((part) => part !== null).join(' ');
  const custodyLabelKey = custodyKey(unit.custodian.type);
  const whoKey = custodyNounKey(unit.custodian.type);
  const who = whoKey === undefined ? '' : t(whoKey);
  const where =
    unit.custodian.type === null
      ? undefined
      : unit.state === 'lost'
        ? t('cat.detail.lastKnown', { where: t(custodyLabelKey ?? 'common.state.unknown') })
        : unit.custodian.type === 'recipient'
          ? t('cat.detail.withCustomer')
          : t(custodyLabelKey ?? 'common.state.unknown');
  const changedTo = (state: string): string | undefined => history.data.find((entry) => entry.kind === 'stateChanged' && entry.to === state)?.occurredAt;
  const lostAt = changedTo('lost');
  const retiredAt = changedTo('retired');
  const next = nextStep(unit, lostAt === undefined ? undefined : dateText(lostAt), retiredAt === undefined ? undefined : dateText(retiredAt), t);
  const today = isoDayIn(sdk.now(), orgTimeZone);
  const outReason = actions.retire === 'blocked-out' ? t('cat.retire.outReason', { assetId: unit.businessId, who }) : undefined;
  const category = unit.category as Category | null;

  const events: TimelineEvent[] = history.data.map((entry) => ({
    id: entry.id,
    happenedAt: entry.occurredAt,
    ...(entry.actorName === null ? {} : { actor: entry.actorName }),
    kind: entry.kind,
    summary: historySummary(entry, t),
    ...(entry.kind === 'moved' ? { custody: true } : {}),
  }));

  return (
    <>
      <DetailLayout>
        <DetailLayout.Header>
          <RecordHeader>
            <PageCrumbs crumbs={[home, { label: t('cat.list.title'), to: '/assets' }, { label: unit.businessId }]} />
            <RecordHeader.Identifier>{unit.businessId}</RecordHeader.Identifier>
            <RecordHeader.Title>{modelTitle}</RecordHeader.Title>
            <RecordHeader.State>
              <StateBadge group={assetGroup} value={unit.state} />
              {unit.grade === null ? null : <StateBadge group={gradeGroup} value={unit.grade} />}
            </RecordHeader.State>
            <RecordHeader.Meta>
              <Freshness />
            </RecordHeader.Meta>
            <RecordHeader.Actions>
              <PrimaryActionBar variant="inline-top">
                {actions.markFound && canFind ? (
                  <PrimaryActionBar.Reason disabled={findGate.reasonKey !== undefined}>
                    <DisabledReason.Target>
                      <PrimaryActionBar.Primary
                        {...(find.saving ? { pending: t('cmd.status.pending.saving') } : {})}
                        onClick={() => {
                          setDialog('found');
                        }}
                      >
                        {t('cat.found.action')}
                      </PrimaryActionBar.Primary>
                    </DisabledReason.Target>
                    <DisabledReason.Text>{findGate.reasonKey === undefined ? '' : t(findGate.reasonKey)}</DisabledReason.Text>
                  </PrimaryActionBar.Reason>
                ) : null}
                {canUpdate && unit.state !== 'retired' ? (
                  <Reasoned reason={updateGate.reasonKey === undefined ? undefined : t(updateGate.reasonKey)}>
                    <Button variant="outline" asChild>
                      <Link to="/assets/$assetId/edit" params={{ assetId: unit.id }}>
                        {t('common.action.edit')}
                      </Link>
                    </Button>
                  </Reasoned>
                ) : null}
                {canRetire && actions.retire !== 'none' ? (
                  <Reasoned reason={outReason ?? (retireGate.reasonKey === undefined ? undefined : t(retireGate.reasonKey))}>
                    <Button
                      variant="outline"
                      onClick={() => {
                        setDialog('retire');
                      }}
                    >
                      {t('cat.retire.action')}
                    </Button>
                  </Reasoned>
                ) : null}
                {canLose && actions.markLost ? (
                  <Reasoned reason={loseGate.reasonKey === undefined ? undefined : t(loseGate.reasonKey)}>
                    <Button
                      variant="outline"
                      onClick={() => {
                        setDialog('lost');
                      }}
                    >
                      {t('cat.lost.action')}
                    </Button>
                  </Reasoned>
                ) : null}
                {saving ? <PrimaryActionBar.Status status="pending" /> : null}
              </PrimaryActionBar>
              <div role="status" aria-live="polite" className="text-body">
                {finished === undefined ? '' : t(lifecycleNotices[finished], { assetId: unit.businessId })}
              </div>
            </RecordHeader.Actions>
          </RecordHeader>
        </DetailLayout.Header>
        <DetailLayout.Side className="lg:col-start-2 lg:row-start-2">
          <section aria-labelledby="asset-where" className="flex flex-col gap-2">
            <h2 id="asset-where" className="text-title-section">
              {t('cat.detail.where')}
            </h2>
            <p className="text-body">{where ?? ''}</p>
            {unit.custodySince === null ? null : <p className="text-caption text-muted-foreground">{t('cat.detail.since', { date: dateText(unit.custodySince) })}</p>}
            {unit.state === 'lost' && unit.lostNote !== null ? <p className="text-body">{t('cat.detail.lostNote', { note: unit.lostNote })}</p> : null}
          </section>
          <section aria-labelledby="asset-next" className="flex flex-col gap-2">
            <h2 id="asset-next" className="text-title-section">
              {t('cat.detail.nextStep')}
            </h2>
            <p className="text-body">{next}</p>
          </section>
          {canCost ? (
            <section aria-labelledby="asset-financial" className="flex flex-col gap-2">
              <h2 id="asset-financial" className="text-title-section">
                {t('cat.detail.financial')}
              </h2>
              {cost.data === undefined ? null : (
                <p className="flex flex-wrap items-baseline gap-2 text-body">
                  <span>{t('cat.form.cost')}</span>
                  <MoneyAmount paise={cost.data} />
                </p>
              )}
              {unit.warrantyEnd === null ? null : <p className="text-body">{t(unit.warrantyEnd < today ? 'cat.detail.warrantyEnded' : 'cat.detail.warranty', { date: dateText(unit.warrantyEnd) })}</p>}
            </section>
          ) : null}
          {/* --- actions (S2-T17) --- */}
          <ActionsPanel assetId={unit.id} />
        </DetailLayout.Side>
        <DetailLayout.Main className="lg:col-start-1 lg:row-start-2">
          <section aria-labelledby="asset-details" className="flex flex-col gap-2">
            <h2 id="asset-details" className="text-title-section">
              {t('cat.detail.details')}
            </h2>
            <dl className="grid max-w-read grid-cols-[auto_1fr] gap-x-4 gap-y-2">
              <dt className="text-label">{t('cat.detail.serial')}</dt>
              <dd data-latin-only className="font-mono text-mono-sm">
                {unit.serial ?? ''}
              </dd>
              {category === null ? null : (
                <>
                  <dt className="text-label">{t('cat.detail.category')}</dt>
                  <dd>{t(`cat.category.${category}`)}</dd>
                </>
              )}
              <dt className="text-label">{t('cat.detail.model')}</dt>
              <dd>{modelTitle}</dd>
              {unit.assetTag === null ? null : (
                <>
                  <dt className="text-label">{t('cat.detail.assetTag')}</dt>
                  <dd>{unit.assetTag}</dd>
                </>
              )}
              {unit.purchaseDate === null ? null : (
                <>
                  <dt className="text-label">{t('cat.detail.purchaseDate')}</dt>
                  <dd>
                    <OrgDate value={unit.purchaseDate} kind="date" />
                  </dd>
                </>
              )}
              {unit.warrantyEnd === null ? null : (
                <>
                  <dt className="text-label">{t('cat.form.warrantyEnd')}</dt>
                  <dd>
                    <OrgDate value={unit.warrantyEnd} kind="date" />
                  </dd>
                </>
              )}
            </dl>
            {unit.grade === null || unit.gradeVerifiedAt === null ? null : <p className="text-body">{t('cat.detail.lastVerified', { grade: unit.grade, date: dateText(unit.gradeVerifiedAt) })}</p>}
          </section>
          <section aria-labelledby="asset-specs" className="flex flex-col gap-2">
            <h2 id="asset-specs" className="text-title-section">
              {t('cat.detail.specs')}
            </h2>
            <SpecList unit={unit} category={category} />
            {unit.specsDifferFromModel ? <p className="text-body text-warning-subtle-foreground">{t('cat.detail.specsDiffer')}</p> : null}
          </section>
          <section aria-labelledby="asset-accessories" className="flex flex-col gap-2">
            <h2 id="asset-accessories" className="text-title-section">
              {t('cat.detail.requiredAccessories')}
            </h2>
            {unit.requiredAccessories.length === 0 ? (
              <p className="text-body text-muted-foreground">{t('cat.detail.none')}</p>
            ) : (
              <ul className="list-disc pl-4 text-body">
                {unit.requiredAccessories.map((entry) => (
                  <li key={entry.name}>
                    {entry.name} × {entry.quantity}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </DetailLayout.Main>
        <DetailLayout.History aria-label={t('cat.detail.historyRegion')}>
          <h2 className="mb-2 text-title-section">{t('cat.detail.history')}</h2>
          <ActionTimeline events={events} />
        </DetailLayout.History>
      </DetailLayout>
      <RetireDialog
        asset={unit}
        open={dialog === 'retire'}
        onOpenChange={(open) => {
          setDialog(open ? 'retire' : undefined);
        }}
        action={retire}
        gate={retireGate}
        reasons={actions.retireReasons}
        onCommitted={() => {
          setDone('retire');
        }}
      />
      <LostDialog
        asset={unit}
        open={dialog === 'lost'}
        onOpenChange={(open) => {
          setDialog(open ? 'lost' : undefined);
        }}
        action={lose}
        gate={loseGate}
        onCommitted={() => {
          setDone('lost');
        }}
      />
      <FoundDialog
        asset={unit}
        open={dialog === 'found'}
        onOpenChange={(open) => {
          setDialog(open ? 'found' : undefined);
        }}
        action={find}
        gate={findGate}
        onCommitted={() => {
          setDone('found');
        }}
      />
    </>
  );
}

// CAT-034 fallback rules without rental data: states whose next step the catalogue alone can state. `out` waits for the rentals spec.
function nextStep(unit: AssetDetail, lostOn: string | undefined, retiredOn: string | undefined, t: ReturnType<typeof useT>): string {
  switch (unit.state) {
    case 'available':
      return t('cat.next.ready');
    case 'inspection':
      return t('cat.next.inspect');
    case 'repair':
      return t('cat.next.repair');
    case 'lost':
      return lostOn === undefined ? t('cat.detail.noNextStep') : t('cat.next.lost', { date: lostOn });
    case 'retired':
      return retiredOn === undefined ? t('cat.detail.noNextStep') : t('cat.next.retired', { date: retiredOn, reason: t(retireReasonKey(unit.retireReason)) });
    default:
      return t('cat.detail.noNextStep');
  }
}

function specText(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? String(value) : '';
}

function SpecList({ unit, category }: { readonly unit: AssetDetail; readonly category: Category | null }) {
  const t = useT();
  const attributes = category === null ? [] : specAttributesFor(category);
  const rows = attributes.flatMap(({ name, rule }) => {
    const value = unit.specs[name];
    if (value === undefined) return [];
    return [{ label: t(`cat.spec.${name}`), value: rule.type === 'enum' ? t(`cat.spec.option.${specText(value)}`) : specText(value) }];
  });
  const extras = unit.extraSpecs.map((extra) => ({ label: extra.label, value: extra.value }));
  if (rows.length === 0 && extras.length === 0) return <p className="text-body text-muted-foreground">{t('cat.spec.notSet')}</p>;
  return (
    <dl className="grid max-w-read grid-cols-[auto_1fr] gap-x-4 gap-y-2">
      {[...rows, ...extras].map((row) => (
        <div key={row.label} className="contents">
          <dt className="text-label">{row.label}</dt>
          <dd>{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}
