import { modelListQuery, selectModelList } from '@gearlivo/sdk';
import { useCan, usePricePolicies, useQuery, useRatesAccess, useSdk } from '@gearlivo/sdk/react';
import { Button, EmptyState, ErrorState, LoadingSkeleton, MoneyAmount, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, useT, useUi } from '@gearlivo/ui-web';
import { useMemo, useState } from 'react';
import { Freshness } from '../freshness.tsx';
import { addDays, isoDayIn, useOrgDateText } from '../org-date.ts';
import { useOnlineGate } from '../use-command-gate.ts';
import { OpsRatesSwitch } from './ops-rates-switch.tsx';
import { RateDialog } from './rate-dialog.tsx';
import type { RateRow } from './rate-dialog.tsx';

type Window = 'active' | 'scheduled' | 'ended';

function windowOf(from: string, to: string | null, today: string): Window {
  if (from > today) return 'scheduled';
  return to !== null && to < today ? 'ended' : 'active';
}

// RF-S01, RF-063: the price windows of every model and basis, current ones first, history below. Policies are read online (RF-043) and only superseded, never edited or deleted (RF-003).
export function RatesScreen() {
  const t = useT();
  const { orgTimeZone } = useUi();
  const sdk = useSdk();
  const dateText = useOrgDateText();
  const policies = usePricePolicies();
  const access = useRatesAccess();
  const canSetSwitch = useCan('org.settings.manage');
  const models = useQuery(modelListQuery(), selectModelList);
  const gate = useOnlineGate(true);
  const [dialog, setDialog] = useState<{ readonly mode: 'create' | 'supersede'; readonly row: RateRow | undefined } | undefined>(undefined);
  const [notice, setNotice] = useState<string | undefined>(undefined);
  const today = isoDayIn(sdk.now(), orgTimeZone);
  const modelName = (id: string): string => {
    const found = models.data.find((model) => model.id === id);
    return found === undefined ? '' : `${found.make} ${found.name}`;
  };

  const items = policies.result?.kind === 'ok' ? policies.result.data.items : undefined;
  const rows = useMemo(
    () =>
      (items ?? [])
        .map((item) => ({ item, window: windowOf(item.effective_from, item.effective_to, today) }))
        .sort((a, b) => Number(a.window === 'ended') - Number(b.window === 'ended') || b.item.effective_from.localeCompare(a.item.effective_from)),
    [items, today],
  );
  const failed = policies.result?.kind === 'unavailable' || policies.result?.kind === 'forbidden' || policies.result?.kind === 'unauthenticated' || policies.result?.kind === 'missing';

  return (
    <>
      <Freshness />
      <p className="max-w-read text-body text-muted-foreground">{t('rf.rates.intro')}</p>
      {canSetSwitch ? <OpsRatesSwitch on={access.operationsCanSetRates} /> : null}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          aria-disabled={gate.allowed ? undefined : true}
          onClick={() => {
            if (gate.allowed) setDialog({ mode: 'create', row: undefined });
          }}
        >
          {t('rf.rates.add')}
        </Button>
        {gate.reasonKey === undefined ? null : <span className="text-caption text-muted-foreground">{t(gate.reasonKey)}</span>}
      </div>
      {notice === undefined ? null : (
        <p role="status" className="text-body">
          {notice}
        </p>
      )}
      {policies.loading ? <LoadingSkeleton shape="line" count={3} /> : null}
      {policies.result?.kind === 'offline' ? (
        <p role="status" className="text-body">
          {t('rf.rates.offline')}
        </p>
      ) : null}
      {failed ? (
        <ErrorState>
          <ErrorState.Body>{t('rf.rates.loadFailed')}</ErrorState.Body>
          <ErrorState.Action>
            <Button variant="outline" onClick={policies.refresh}>
              {t('common.action.retry')}
            </Button>
          </ErrorState.Action>
        </ErrorState>
      ) : null}
      {items !== undefined && rows.length === 0 ? (
        <EmptyState>
          <EmptyState.Title>{t('rf.policies.empty')}</EmptyState.Title>
          <EmptyState.Body>{t('rf.policies.emptyBody')}</EmptyState.Body>
        </EmptyState>
      ) : null}
      {rows.length === 0 ? null : (
        <Table>
          <caption className="sr-only">{t('rf.rates.title')}</caption>
          <TableHeader>
            <TableRow>
              <TableHead>{t('rf.rates.column.model')}</TableHead>
              <TableHead>{t('rf.rates.column.basis')}</TableHead>
              <TableHead>{t('rf.rates.column.rate')}</TableHead>
              <TableHead>{t('rf.rates.column.deposit')}</TableHead>
              <TableHead>{t('rf.rates.column.from')}</TableHead>
              <TableHead>{t('rf.rates.column.until')}</TableHead>
              <TableHead>{t('rf.rates.column.window')}</TableHead>
              <TableHead>
                <span className="sr-only">{t('gp.line.actions')}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(({ item, window }) => {
              const name = modelName(item.model_id);
              const row: RateRow = { policyId: item.policy_id, modelId: item.model_id, modelName: name, basis: item.rate_basis, ratePaise: item.rate_paise, depositPaise: item.expected_deposit_paise };
              return (
                <TableRow key={item.policy_id} data-window={window}>
                  <TableCell>{name}</TableCell>
                  <TableCell>{t(`gp.wizard.rate.${item.rate_basis}`)}</TableCell>
                  <TableCell>
                    <MoneyAmount paise={item.rate_paise} />
                  </TableCell>
                  <TableCell>{item.expected_deposit_paise === null ? '' : <MoneyAmount paise={item.expected_deposit_paise} />}</TableCell>
                  <TableCell>{dateText(item.effective_from)}</TableCell>
                  <TableCell>{item.effective_to === null ? t('rf.rates.openEnded') : dateText(item.effective_to)}</TableCell>
                  <TableCell>{t(`rf.window.${window}`)}</TableCell>
                  <TableCell>
                    {item.effective_to === null ? (
                      <Button
                        variant="outline"
                        size="sm"
                        aria-label={t('rf.rates.changeFor', { model: name, basis: t(`gp.wizard.rate.${item.rate_basis}`) })}
                        aria-disabled={gate.allowed ? undefined : true}
                        onClick={() => {
                          if (gate.allowed) setDialog({ mode: 'supersede', row });
                        }}
                      >
                        {t('rf.rates.change')}
                      </Button>
                    ) : null}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
      {dialog === undefined ? null : (
        <RateDialog
          mode={dialog.mode}
          row={dialog.row}
          models={models.data.filter((model) => !model.archived).map((model) => ({ id: model.id, name: `${model.make} ${model.name}` }))}
          today={today}
          tomorrow={addDays(today, 1)}
          onClose={() => {
            setDialog(undefined);
          }}
          onSaved={() => {
            setDialog(undefined);
            setNotice(t('rf.policy.saved'));
            policies.refresh();
          }}
        />
      )}
    </>
  );
}
