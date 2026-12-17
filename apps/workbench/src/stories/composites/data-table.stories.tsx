import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { Button, DataTable, Input, StateBadge, useT } from '@gearlivo/ui-web';
import type { DataTableColumn, DataTableProps, DataTableQuery } from '@gearlivo/ui-web';

const meta = { title: 'Composites/DataTable', parameters: { layout: 'fullscreen' } } satisfies Meta;
export default meta;
type Story = StoryObj;

interface AssetRow {
  id: string;
  serial: string;
  model: string;
  state: string;
}

const ROWS: AssetRow[] = [
  { id: 'a1', serial: 'GL-LT-00231', model: 'Dell Latitude 5440', state: 'out' },
  { id: 'a2', serial: 'GL-LT-00232', model: 'Dell Latitude 5440', state: 'available' },
  { id: 'a3', serial: 'GL-PR-00018', model: 'Epson EB-X49 projector', state: 'inspection' },
  { id: 'a4', serial: 'GL-CM-00007', model: 'Canon EOS R6', state: 'repair' },
];

const COLUMNS: DataTableColumn<AssetRow>[] = [
  { id: 'serial', label: 'Serial', sortable: true, cell: (row) => <span className="font-mono text-mono-sm">{row.serial}</span> },
  { id: 'model', label: 'Model', sortable: true, cell: (row) => row.model },
  { id: 'state', label: 'State', cell: (row) => <StateBadge group="asset" value={row.state} context="row" size="sm" /> },
];

type Options = Partial<Pick<DataTableProps<AssetRow>, 'density' | 'state' | 'selectedRowIds' | 'rowActions'>> & { rows?: AssetRow[]; toolbar?: boolean };

function Table({ rows = ROWS, toolbar = false, ...options }: Options) {
  const t = useT();
  const [query, setQuery] = useState<DataTableQuery>({ page: 1 });
  return (
    <DataTable
      columns={COLUMNS}
      rows={rows}
      getRowId={(row) => row.id}
      query={query}
      onQueryChange={setQuery}
      totalCount={rows.length}
      pageSize={25}
      caption="Assets"
      onRetry={() => undefined}
      {...options}
    >
      {toolbar ? (
        <DataTable.Toolbar>
          <Input aria-label={t('shl.nav.assets')} placeholder={t('shl.nav.assets')} className="max-w-64" />
        </DataTable.Toolbar>
      ) : null}
      <DataTable.Empty>{t('common.empty.filtered.title')}</DataTable.Empty>
    </DataTable>
  );
}

export const Comfortable: Story = { parameters: { covers: ['density:comfortable', 'state:ready'] }, render: () => <Table density="comfortable" toolbar /> };
export const Dense: Story = { parameters: { covers: ['density:dense'] }, render: () => <Table density="dense" /> };
export const Loading: Story = { parameters: { covers: ['state:loading'] }, render: () => <Table state="loading" /> };
export const ErrorState: Story = { name: 'Error', parameters: { covers: ['state:error'] }, render: () => <Table state="error" /> };
export const Empty: Story = { render: () => <Table rows={[]} /> };
export const SelectedRow: Story = { render: () => <Table selectedRowIds={new Set(['a2'])} /> };
export const WithRowActions: Story = {
  render: () => <Table rowActions={() => <Button variant="ghost" size="sm">Open</Button>} />,
};
