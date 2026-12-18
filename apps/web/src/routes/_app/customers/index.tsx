import { useCan, useCommand, useCustomers } from '@gearlivo/sdk/react';
import type { CustomerListItem } from '@gearlivo/sdk';
import { Checkbox, DataTable, EmptyState, Input, Label, OrgDate, useT } from '@gearlivo/ui-web';
import type { DataTableColumn } from '@gearlivo/ui-web';
import { Link, createFileRoute } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { ContactBadge } from '../../../app/customers/contact-badge.tsx';
import { customerListStateOf, customerPageSize, customerSearchSchema, customerSearchWith, hasCustomerFilter } from '../../../app/customers/customer-search.ts';
import type { CustomerSearch } from '../../../app/customers/customer-search.ts';
import { Freshness } from '../../../app/freshness.tsx';
import { GatedPrimary } from '../../../app/gated-primary.tsx';
import { requireCanSee } from '../../../app/guards.ts';
import { PageHeader, useHomeCrumb } from '../../../app/page-header.tsx';
import { useCommandGate } from '../../../app/use-command-gate.ts';

export const Route = createFileRoute('/_app/customers/')({
  validateSearch: customerSearchSchema,
  beforeLoad: ({ context }) => {
    // CUR-S01 is hidden for warehouse and technician: their `customer.read` is scoped or absent.
    requireCanSee(context, 'customer.read');
  },
  loader: async ({ context }) => {
    await context.i18n.enterRoute(['cur', 'cmd']);
  },
  component: CustomersPage,
});

// CUR-S01: who we rent to and who has our devices now. Search and filters live in the URL and run as SQL on the replica (CUR-036).
function CustomersPage() {
  const t = useT();
  const home = useHomeCrumb();
  const navigate = Route.useNavigate();
  const search = Route.useSearch();
  const state = customerListStateOf(search);
  const canCreate = useCan('customer.manage');
  const createGate = useCommandGate(useCommand('customer.create'), 'customer.manage');
  const list = useCustomers({ search: state.q, hasDevices: state.hasDevices, unverified: state.unverified, limit: customerPageSize, offset: (state.page - 1) * customerPageSize });
  const [text, setText] = useState(state.q);
  useEffect(() => {
    setText(state.q);
  }, [state.q]);

  function go(change: Partial<Record<keyof CustomerSearch, string | undefined>>, replace = false): void {
    void navigate({ search: (previous) => customerSearchWith(previous, change), replace });
  }

  const columns: readonly DataTableColumn<CustomerListItem>[] = [
    {
      id: 'name',
      label: t('cur.col.customer'),
      cell: (item) => (
        <Link to="/customers/$customerId" params={{ customerId: item.id }} className="text-link underline">
          {item.legalName}
        </Link>
      ),
    },
    { id: 'devices', label: t('cur.col.devices'), cell: (item) => item.devicesOut },
    { id: 'rentals', label: t('cur.col.rentals'), cell: (item) => item.openRentals, className: 'hidden md:table-cell' },
    { id: 'contact', label: t('cur.col.contact'), cell: (item) => <ContactBadge labelKey={item.hasVerifiedContact ? 'cur.contact.verified' : 'cur.contact.unverified'} /> },
    {
      id: 'last',
      label: t('cur.col.lastRental'),
      cell: (item) => (item.lastRentalOn === null ? t('cur.list.noRental') : <OrgDate value={item.lastRentalOn} kind="date" />),
      className: 'hidden lg:table-cell',
    },
  ];

  const newCustomer = canCreate ? (
    <GatedPrimary asChild reasonKey={createGate.reasonKey} pendingLabel={undefined}>
      <Link to="/customers/new">{t('cur.list.new')}</Link>
    </GatedPrimary>
  ) : null;

  return (
    <>
      <PageHeader crumbs={[home, { label: t('cur.nav.customers') }]} title={t('cur.nav.customers')} />
      <div className="flex flex-wrap items-center gap-4">
        {newCustomer}
        <Freshness />
      </div>
      <section aria-label={t('cur.list.filters')} className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end gap-4">
          <div className="flex min-w-64 flex-1 flex-col gap-2">
            <Label htmlFor="customer-search">{t('cur.list.search')}</Label>
            <Input
              id="customer-search"
              type="search"
              autoComplete="off"
              autoFocus
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                go({ q: event.target.value }, true);
              }}
            />
          </div>
          <div className="flex items-center gap-2 pb-2">
            <Checkbox
              id="customer-filter-devices"
              checked={state.hasDevices}
              onCheckedChange={(checked) => {
                go({ devices: checked === true ? '1' : undefined });
              }}
            />
            <Label htmlFor="customer-filter-devices">{t('cur.list.filterDevices')}</Label>
          </div>
          <div className="flex items-center gap-2 pb-2">
            <Checkbox
              id="customer-filter-unverified"
              checked={state.unverified}
              onCheckedChange={(checked) => {
                go({ unverified: checked === true ? '1' : undefined });
              }}
            />
            <Label htmlFor="customer-filter-unverified">{t('cur.list.filterUnverified')}</Label>
          </div>
        </div>
        <p role="status" aria-live="polite" className="text-body">
          {list.loading ? '' : list.total === 0 && hasCustomerFilter(state) ? t('cur.list.noMatch') : t('cur.list.count', { count: list.total })}
        </p>
      </section>
      <DataTable
        columns={columns}
        rows={list.items}
        getRowId={(item) => item.id}
        query={{ page: state.page }}
        onQueryChange={(next) => {
          go({ page: next.page === 1 ? undefined : String(next.page) });
        }}
        totalCount={list.total}
        pageSize={customerPageSize}
        caption={t('cur.nav.customers')}
        state={list.loading ? 'loading' : 'ready'}
      >
        <DataTable.Empty>
          {hasCustomerFilter(state) ? (
            <EmptyState
              variant="filtered"
              onClearFilters={() => {
                void navigate({ search: {} });
              }}
            />
          ) : (
            <EmptyState>
              <EmptyState.Title>{t('cur.list.empty')}</EmptyState.Title>
              {newCustomer === null ? null : <EmptyState.Action>{newCustomer}</EmptyState.Action>}
            </EmptyState>
          )}
        </DataTable.Empty>
      </DataTable>
    </>
  );
}
