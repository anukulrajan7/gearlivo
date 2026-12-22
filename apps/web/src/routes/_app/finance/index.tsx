import type { Receivables } from '@gearlivo/contracts';
import { useReceivables, useReceivablesSummary, useSyncStatus } from '@gearlivo/sdk/react';
import { DataTable, EmptyState, ErrorState, Input, Label, LoadingSkeleton, MoneyAmount, OrgDate, useT } from '@gearlivo/ui-web';
import type { DataTableColumn } from '@gearlivo/ui-web';
import { Link, createFileRoute } from '@tanstack/react-router';
import { receivablesPageSize, receivablesSearchSchema, receivablesSearchWith, receivablesStateOf } from '../../../app/finance/search.ts';
import type { ReceivablesSearch } from '../../../app/finance/search.ts';
import { useSettled } from '../../../app/finance/use-settled.ts';
import { requireCan } from '../../../app/guards.ts';
import { NotAvailable } from '../../../app/not-available.tsx';
import { PageHeader, useHomeCrumb } from '../../../app/page-header.tsx';

export const Route = createFileRoute('/_app/finance/')({
  validateSearch: receivablesSearchSchema,
  beforeLoad: ({ context }) => {
    // RF-051: customer-level money needs the full finance.read, not the rental-level one.
    requireCan(context, 'finance.read');
  },
  loader: async ({ context }) => {
    await context.i18n.enterRoute(['cmd', 'rf']);
  },
  component: ReceivablesPage,
});

type Item = Receivables['items'][number];

// RF-S03, RF-041, RF-043: what to collect. Online only; estimates are shown apart and are never part of a due.
function ReceivablesPage() {
  const t = useT();
  const home = useHomeCrumb();
  const navigate = Route.useNavigate();
  const search = Route.useSearch();
  const state = receivablesStateOf(search);
  const connected = useSyncStatus().input.connected;
  const q = useSettled(state.q);
  const list = useReceivables({ q: q === '' ? undefined : q, limit: receivablesPageSize, offset: (state.page - 1) * receivablesPageSize });
  const summary = useReceivablesSummary();

  const results = [list.result, summary.result];
  if (results.some((result) => result?.kind === 'forbidden')) return <NotAvailable variant="403" />;
  const offline = !connected || results.some((result) => result?.kind === 'offline');
  const failed = !offline && results.some((result) => result !== undefined && result.kind !== 'ok');
  const page = q === state.q && list.result?.kind === 'ok' ? list.result.data : undefined;
  const total = summary.result?.kind === 'ok' ? summary.result.data : undefined;
  const count = page?.summary.customer_count ?? 0;
  const filtered = state.q !== '' || state.page > 1;

  function go(change: Partial<Record<keyof ReceivablesSearch, string | undefined>>, replace = false): void {
    void navigate({ search: (previous) => receivablesSearchWith(previous, change), replace });
  }

  const columns: readonly DataTableColumn<Item>[] = [
    {
      id: 'customer',
      label: t('rf.receivables.column.customer'),
      cell: (item) => (
        <Link to="/finance/customers/$customerId" params={{ customerId: item.customer_id }} className="text-link underline">
          {item.customer_name}
        </Link>
      ),
    },
    { id: 'due', label: t('rf.receivables.column.due'), cell: (item) => <MoneyAmount paise={item.due_paise} /> },
    { id: 'estimated', label: t('rf.receivables.column.estimated'), cell: (item) => <MoneyAmount paise={item.estimated_paise} /> },
    {
      id: 'lastPayment',
      label: t('rf.receivables.column.lastPayment'),
      cell: (item) => (item.last_payment_on === null ? t('rf.receivables.noPayment') : <OrgDate value={item.last_payment_on} kind="date" />),
    },
    { id: 'openRentals', label: t('rf.receivables.column.openRentals'), cell: (item) => item.open_rentals },
  ];

  return (
    <>
      <PageHeader crumbs={[home, { label: t('shl.nav.finance') }]} title={t('rf.receivables.title')} />
      {offline ? <p role="status" className="text-body">{t('rf.offline.unavailable')}</p> : null}
      {failed ? (
        <ErrorState
          variant="inline"
          onRetry={() => {
            list.refresh();
            summary.refresh();
          }}
        />
      ) : null}
      {offline ? null : (
        <div className="flex max-w-read flex-col gap-2">
          <Label htmlFor="receivables-search">{t('rf.receivables.search')}</Label>
          <Input
            id="receivables-search"
            type="search"
            autoComplete="off"
            maxLength={200}
            value={search.q ?? ''}
            onChange={(event) => {
              go({ q: event.target.value }, true);
            }}
          />
        </div>
      )}
      {offline || failed ? null : (
        <>
          {total === undefined ? (
            <LoadingSkeleton shape="line" count={1} />
          ) : total.customer_count === 0 ? null : (
            <p data-receivables-total="" className="flex flex-wrap items-baseline gap-2 text-title-card">
              <span>{t('rf.receivables.totalDue')}</span>
              <MoneyAmount paise={total.total_due_paise} qualifier={t('common.state.qualifier.billed')} />
              <span className="text-caption text-muted-foreground">{t(total.includes_tax ? 'rf.gst.incl' : 'rf.gst.excl')}</span>
            </p>
          )}
          <p role="status" aria-live="polite" className="text-body">
            {page === undefined ? '' : count === 0 && state.q !== '' ? t('rf.receivables.noMatch') : t('rf.receivables.count', { count })}
          </p>
          <DataTable
            columns={columns}
            rows={page?.items ?? []}
            getRowId={(item) => item.customer_id}
            query={{ page: state.page }}
            onQueryChange={(next) => {
              go({ page: next.page === 1 ? undefined : String(next.page) });
            }}
            totalCount={count}
            pageSize={receivablesPageSize}
            caption={t('rf.receivables.title')}
            state={page === undefined ? 'loading' : 'ready'}
          >
            <DataTable.Empty>
              {filtered ? (
                <EmptyState
                  variant="filtered"
                  onClearFilters={() => {
                    void navigate({ search: {} });
                  }}
                />
              ) : (
                <EmptyState>
                  <EmptyState.Title>{t('rf.receivables.empty')}</EmptyState.Title>
                </EmptyState>
              )}
            </DataTable.Empty>
          </DataTable>
        </>
      )}
    </>
  );
}
