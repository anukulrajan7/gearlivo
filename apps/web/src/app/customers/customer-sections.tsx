import { GST_STATES } from '@gearlivo/sdk';
import type { ContactVersionView, DeliveryAddress, RecipientDevice, RecipientItem, RentalListItem } from '@gearlivo/sdk';
import { DataTable, EmptyState, OrgDate, useT } from '@gearlivo/ui-web';
import type { DataTableColumn } from '@gearlivo/ui-web';
import { Link } from '@tanstack/react-router';
import { ContactBadge } from './contact-badge.tsx';

export function RecipientsTable({ customerId, recipients, loading }: { readonly customerId: string; readonly recipients: readonly RecipientItem[]; readonly loading: boolean }) {
  const t = useT();
  const columns: readonly DataTableColumn<RecipientItem>[] = [
    {
      id: 'name',
      label: t('cur.col.recipient'),
      cell: (item) => (
        <Link to="/customers/$customerId/recipients/$recipientId" params={{ customerId, recipientId: item.id }} className="text-link underline">
          {item.displayName ?? t('cur.recipient.nameMissing')}
        </Link>
      ),
    },
    { id: 'employee', label: t('cur.col.employeeId'), cell: (item) => item.employeeId ?? '', className: 'hidden md:table-cell' },
    { id: 'status', label: t('cur.col.status'), cell: (item) => <ContactBadge labelKey={item.active ? 'cur.recipient.active' : 'cur.recipient.inactive'} /> },
    { id: 'devices', label: t('cur.col.devices'), cell: (item) => item.devicesOut },
  ];
  return (
    <DataTable
      columns={columns}
      rows={recipients}
      getRowId={(item) => item.id}
      query={{ page: 1 }}
      onQueryChange={() => undefined}
      totalCount={recipients.length}
      pageSize={Math.max(recipients.length, 1)}
      caption={t('cur.tab.recipients')}
      state={loading ? 'loading' : 'ready'}
    >
      <DataTable.Empty>
        <EmptyState>
          <EmptyState.Title>{t('cur.recipients.empty')}</EmptyState.Title>
        </EmptyState>
      </DataTable.Empty>
    </DataTable>
  );
}

export function DevicesTable({ devices, loading, emptyKey, withRecipient }: { readonly devices: readonly RecipientDevice[]; readonly loading: boolean; readonly emptyKey: string; readonly withRecipient: boolean }) {
  const t = useT();
  const columns: readonly DataTableColumn<RecipientDevice>[] = [
    {
      id: 'asset',
      label: t('cur.col.device'),
      cell: (item) => (
        <span className="flex flex-col">
          <span data-latin-only className="font-mono text-mono-sm">
            {item.businessId ?? ''}
          </span>
          <span className="text-caption text-muted-foreground">{item.modelName ?? ''}</span>
        </span>
      ),
    },
    ...(withRecipient ? [{ id: 'recipient', label: t('cur.col.recipient'), cell: (item: RecipientDevice) => item.recipientName ?? '' }] : []),
    { id: 'due', label: t('cur.col.due'), cell: (item) => <OrgDate value={item.endOn} kind="date" /> },
  ];
  return (
    <DataTable
      columns={columns}
      rows={devices}
      getRowId={(item) => item.id}
      query={{ page: 1 }}
      onQueryChange={() => undefined}
      totalCount={devices.length}
      pageSize={Math.max(devices.length, 1)}
      caption={t('cur.tab.devices')}
      state={loading ? 'loading' : 'ready'}
    >
      <DataTable.Empty>
        <EmptyState>
          <EmptyState.Title>{t(emptyKey)}</EmptyState.Title>
        </EmptyState>
      </DataTable.Empty>
    </DataTable>
  );
}

const rentalStatusKeys: Readonly<Record<string, string>> = {
  draft: 'cur.rentals.status.draft',
  reserved: 'cur.rentals.status.reserved',
  active: 'cur.rentals.status.active',
  partially_returned: 'cur.rentals.status.partially_returned',
  completed: 'cur.rentals.status.completed',
  cancelled: 'cur.rentals.status.cancelled',
};

export function RentalsTable({ rentals, loading }: { readonly rentals: readonly RentalListItem[]; readonly loading: boolean }) {
  const t = useT();
  const columns: readonly DataTableColumn<RentalListItem>[] = [
    {
      id: 'dates',
      label: t('cur.col.dates'),
      cell: (item) => (
        <span>
          <OrgDate value={item.startOn} kind="date" /> – <OrgDate value={item.endOn} kind="date" />
        </span>
      ),
    },
    { id: 'status', label: t('cur.col.status'), cell: (item) => t(rentalStatusKeys[item.status] ?? 'cur.rentals.status.unknown') },
    { id: 'lines', label: t('cur.col.devices'), cell: (item) => item.lineCount },
  ];
  return (
    <DataTable
      columns={columns}
      rows={rentals}
      getRowId={(item) => item.id}
      query={{ page: 1 }}
      onQueryChange={() => undefined}
      totalCount={rentals.length}
      pageSize={Math.max(rentals.length, 1)}
      caption={t('cur.tab.rentals')}
      state={loading ? 'loading' : 'ready'}
    >
      <DataTable.Empty>
        <EmptyState>
          <EmptyState.Title>{t('cur.rentals.empty')}</EmptyState.Title>
        </EmptyState>
      </DataTable.Empty>
    </DataTable>
  );
}

// Side pane: the verified contact with its label (CUR-039), or "Not verified" when no version is verified yet.
export function ContactCard({ headingId, heading, active, phoneNote }: { readonly headingId: string; readonly heading: string; readonly active: ContactVersionView | undefined; readonly phoneNote: boolean }) {
  const t = useT();
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <h2 id={headingId} className="text-title-section">
        {heading}
      </h2>
      {active === undefined ? (
        <ContactBadge labelKey="cur.contact.unverified" />
      ) : (
        <>
          <p className="text-body">{active.name}</p>
          {active.maskedEmail === null ? null : (
            <p data-latin-only className="text-body">
              {active.maskedEmail}
            </p>
          )}
          {active.phone === null ? null : (
            <p className="text-body">
              {active.phone} {phoneNote ? <span className="text-caption text-muted-foreground">{t('cur.contact.unverified')}</span> : null}
            </p>
          )}
          <ContactBadge labelKey={active.statusLabelKey} />
        </>
      )}
    </section>
  );
}

export function AddressBlock({ lines, city, state, pin }: { readonly lines: string; readonly city: string; readonly state: string; readonly pin: string }) {
  const stateName = GST_STATES.find((entry) => entry.code === state)?.name ?? state;
  return <p className="text-body">{[lines, city, stateName, pin].filter((part) => part !== '').join(', ')}</p>;
}

export function DeliveryAddresses({ addresses }: { readonly addresses: readonly DeliveryAddress[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {addresses
        .filter((address) => !address.retired)
        .map((address) => (
          <li key={address.id} className="flex flex-col">
            <span className="text-label">{address.label}</span>
            <AddressBlock lines={address.lines} city={address.city} state={address.state} pin={address.pin} />
          </li>
        ))}
    </ul>
  );
}
