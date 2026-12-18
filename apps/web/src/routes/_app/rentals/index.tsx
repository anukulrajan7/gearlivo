import { RENTAL_STATUSES } from '@gearlivo/sdk';
import type { RentalListItem } from '@gearlivo/sdk';
import { useRentals, useSlice2Abilities } from '@gearlivo/sdk/react';
import { DataTable, EmptyState, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, StateBadge, useT } from '@gearlivo/ui-web';
import type { DataTableColumn } from '@gearlivo/ui-web';
import { Link, createFileRoute } from '@tanstack/react-router';
import { Freshness } from '../../../app/freshness.tsx';
import { GatedPrimary } from '../../../app/gated-primary.tsx';
import { requireCanSee } from '../../../app/guards.ts';
import { useOrgDateText } from '../../../app/org-date.ts';
import { PageHeader, useHomeCrumb } from '../../../app/page-header.tsx';
import { DueSection } from '../../../app/rentals/due-section.tsx';
import { rentalGroup, rentalLabel } from '../../../app/rentals/labels.ts';
import { rentalsListStateOf, rentalsPageSize, rentalsSearchSchema } from '../../../app/rentals/rentals-search.ts';

export const Route = createFileRoute('/_app/rentals/')({
  validateSearch: rentalsSearchSchema,
  beforeLoad: ({ context }) => {
    // GP-S01: the warehouse reads the list without money; the technician has no Rentals entry (rental.read is not theirs).
    requireCanSee(context, 'rental.read');
  },
  loader: async ({ context }) => {
    await context.i18n.enterRoute(['cmd', 'gp']);
  },
  component: RentalsPage,
});

const any = '__any';

// GP-S01: rows come from the replica (GP-008). The due groups sit above the table, derived on this device (GP-051).
function RentalsPage() {
  const t = useT();
  const home = useHomeCrumb();
  const dateText = useOrgDateText();
  const navigate = Route.useNavigate();
  const state = rentalsListStateOf(Route.useSearch());
  const abilities = useSlice2Abilities();
  const rentals = useRentals(state.status === undefined ? {} : { status: state.status });
  const rows = rentals.data.slice((state.page - 1) * rentalsPageSize, state.page * rentalsPageSize);

  const columns: readonly DataTableColumn<RentalListItem>[] = [
    {
      id: 'rental',
      label: t('gp.list.column.rental'),
      cell: (item) => (
        <Link to="/rentals/$rentalId" params={{ rentalId: item.id }} data-latin-only className="font-mono text-mono-sm text-link underline">
          {rentalLabel(item.id)}
        </Link>
      ),
    },
    { id: 'customer', label: t('gp.list.column.customer'), cell: (item) => item.customerName ?? '' },
    { id: 'status', label: t('gp.list.column.status'), cell: (item) => <StateBadge group={rentalGroup} value={item.status} size="sm" /> },
    { id: 'dates', label: t('gp.list.column.dates'), cell: (item) => t('gp.list.dateRange', { start: dateText(item.startOn), end: dateText(item.endOn) }), className: 'hidden md:table-cell' },
    { id: 'units', label: t('gp.list.column.units'), cell: (item) => t('gp.list.units', { count: item.lineCount }) },
  ];

  const newRental = abilities.createRental ? (
    <GatedPrimary asChild reasonKey={undefined} pendingLabel={undefined}>
      <Link to="/rentals/new">{t('gp.list.new')}</Link>
    </GatedPrimary>
  ) : null;

  return (
    <>
      <PageHeader crumbs={[home, { label: t('gp.list.title') }]} title={t('gp.list.title')} />
      <div className="flex flex-wrap items-center gap-4">
        {newRental}
        <Link to="/rentals/due" className="text-link underline">
          {t('gp.list.dueLink')}
        </Link>
        <Freshness />
      </div>
      <DueSection />
      <div className="flex flex-col gap-2">
        <Label htmlFor="rental-filter-status">{t('gp.list.filterStatus')}</Label>
        <Select
          value={state.status ?? any}
          onValueChange={(next) => {
            void navigate({ search: next === any ? {} : { status: next } });
          }}
        >
          <SelectTrigger id="rental-filter-status" className="w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={any}>{t('gp.list.statusAny')}</SelectItem>
            {RENTAL_STATUSES.map((value) => (
              <SelectItem key={value} value={value}>
                {t(`gp.rental.status.${value}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <p role="status" aria-live="polite" className="text-body">
        {rentals.loading ? '' : t('gp.list.count', { count: rentals.data.length })}
      </p>
      <DataTable
        columns={columns}
        rows={rows}
        getRowId={(item) => item.id}
        query={{ page: state.page }}
        onQueryChange={(next) => {
          void navigate({ search: (previous) => ({ ...previous, page: next.page === 1 ? undefined : String(next.page) }) });
        }}
        totalCount={rentals.data.length}
        pageSize={rentalsPageSize}
        caption={t('gp.list.title')}
        state={rentals.loading ? 'loading' : 'ready'}
      >
        <DataTable.Empty>
          {state.status === undefined ? (
            <EmptyState>
              <EmptyState.Title>{t('gp.list.emptyTitle')}</EmptyState.Title>
              <EmptyState.Body>{t('gp.list.emptyBody')}</EmptyState.Body>
              {newRental === null ? null : <EmptyState.Action>{newRental}</EmptyState.Action>}
            </EmptyState>
          ) : (
            <EmptyState
              variant="filtered"
              onClearFilters={() => {
                void navigate({ search: {} });
              }}
            />
          )}
        </DataTable.Empty>
      </DataTable>
    </>
  );
}
