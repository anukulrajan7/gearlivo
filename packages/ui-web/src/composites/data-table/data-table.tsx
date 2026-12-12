import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react';
import { Children, isValidElement, useState } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../../lib/cn.ts';
import { Icon } from '../../lib/icon.tsx';
import { useT } from '../../lib/ui-context.tsx';
import { Button } from '../../primitives/button.tsx';
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '../../primitives/table.tsx';
import { ErrorState } from '../error-state/error-state.tsx';
import { LoadingSkeleton } from '../loading-skeleton/loading-skeleton.tsx';

export type SortDirection = 'asc' | 'desc';

export interface DataTableQuery {
  sort?: { column: string; direction: SortDirection };
  page: number;
  filters?: Readonly<Record<string, string>>;
}

export interface DataTableColumn<Row> {
  id: string;
  label: string;
  sortable?: boolean;
  cell: (row: Row) => ReactNode;
  className?: string;
}

export interface DataTableProps<Row> {
  columns: readonly DataTableColumn<Row>[];
  rows: readonly Row[];
  getRowId: (row: Row) => string;
  query: DataTableQuery;
  onQueryChange: (query: DataTableQuery) => void;
  totalCount: number;
  pageSize: number;
  caption: string;
  density?: 'comfortable' | 'dense';
  state?: 'ready' | 'loading' | 'error';
  onRetry?: () => void;
  selectedRowIds?: ReadonlySet<string>;
  rowActions?: (row: Row) => ReactNode;
  children?: ReactNode;
}

// DS-021: rows arrive already sorted, filtered and paged by the SDK query. This component only reports what the user asked for.
function DataTableRoot<Row>({
  columns,
  rows,
  getRowId,
  query,
  onQueryChange,
  totalCount,
  pageSize,
  caption,
  density = 'comfortable',
  state = 'ready',
  onRetry,
  selectedRowIds,
  rowActions,
  children,
}: DataTableProps<Row>) {
  const t = useT();
  const [announcement, setAnnouncement] = useState('');
  let toolbar: ReactNode = null;
  let empty: ReactNode = null;
  let footer: ReactNode = null;
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    if (child.type === DataTableToolbar) toolbar = child;
    if (child.type === DataTableEmpty) empty = child;
    if (child.type === DataTablePagination) footer = child;
  });
  const lastPage = Math.max(1, Math.ceil(totalCount / pageSize));
  const span = columns.length + (rowActions === undefined ? 0 : 1);

  function sortBy(column: DataTableColumn<Row>) {
    const direction: SortDirection = query.sort?.column === column.id && query.sort.direction === 'asc' ? 'desc' : 'asc';
    onQueryChange({ ...query, sort: { column: column.id, direction }, page: 1 });
    setAnnouncement(t(direction === 'asc' ? 'common.table.sortedAsc' : 'common.table.sortedDesc', { column: column.label }));
  }

  return (
    <div data-data-table="" data-density={density} className="flex flex-col gap-2">
      {toolbar}
      <Table>
        <TableCaption className="sr-only">{caption}</TableCaption>
        <TableHeader>
          <TableRow>
            {columns.map((column) => (
              <DataTableHeader key={column.id} label={column.label} sortable={column.sortable === true} direction={query.sort?.column === column.id ? query.sort.direction : undefined} onSort={() => { sortBy(column); }} />
            ))}
            {rowActions === undefined ? null : <TableHead className="w-0" />}
          </TableRow>
        </TableHeader>
        <TableBody>
          {state === 'loading' ? (
            <TableRow>
              <TableCell colSpan={span}>
                <LoadingSkeleton shape="row" count={3} />
              </TableCell>
            </TableRow>
          ) : null}
          {state === 'error' ? (
            <TableRow>
              <TableCell colSpan={span}>
                <ErrorState variant="inline" {...(onRetry === undefined ? {} : { onRetry })} />
              </TableCell>
            </TableRow>
          ) : null}
          {state === 'ready' && rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={span}>{empty}</TableCell>
            </TableRow>
          ) : null}
          {state === 'ready'
            ? rows.map((row) => {
                const id = getRowId(row);
                return (
                  <DataTableRow key={id} density={density} selected={selectedRowIds?.has(id) === true}>
                    {columns.map((column) => (
                      <DataTableCell key={column.id} className={column.className}>
                        {column.cell(row)}
                      </DataTableCell>
                    ))}
                    {rowActions === undefined ? null : (
                      <DataTableCell>
                        <DataTableRowActions>{rowActions(row)}</DataTableRowActions>
                      </DataTableCell>
                    )}
                  </DataTableRow>
                );
              })
            : null}
        </TableBody>
      </Table>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-caption text-muted-foreground">{t('common.table.rows', { count: totalCount })}</p>
        <div className="flex items-center gap-2">
          {footer}
          <Button
            variant="outline"
            size="sm"
            aria-disabled={query.page <= 1 ? true : undefined}
            onClick={() => {
              if (query.page > 1) onQueryChange({ ...query, page: query.page - 1 });
            }}
          >
            {t('common.table.prevPage')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            aria-disabled={query.page >= lastPage ? true : undefined}
            onClick={() => {
              if (query.page < lastPage) onQueryChange({ ...query, page: query.page + 1 });
            }}
          >
            {t('common.table.nextPage')}
          </Button>
        </div>
      </div>
      <p data-sort-announcement="" aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}

function DataTableToolbar({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex flex-wrap items-center gap-2', className)} {...props} />;
}

function DataTableEmpty({ children }: { children?: ReactNode }) {
  return <>{children}</>;
}

function DataTablePagination({ children }: { children?: ReactNode }) {
  return <>{children}</>;
}

interface HeaderProps {
  label: string;
  sortable: boolean;
  direction: SortDirection | undefined;
  onSort: () => void;
}

// DS-022: the header is a button inside the column header; aria-sort sits on the column header.
function DataTableHeader({ label, sortable, direction, onSort }: HeaderProps) {
  const ariaSort = direction === undefined ? undefined : direction === 'asc' ? 'ascending' : 'descending';
  const glyph = direction === undefined ? ChevronsUpDown : direction === 'asc' ? ArrowUp : ArrowDown;
  return (
    <TableHead aria-sort={sortable ? ariaSort : undefined}>
      {sortable ? (
        <button
          type="button"
          onClick={onSort}
          className="inline-flex min-h-8 items-center gap-2 rounded-sm outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {label}
          <Icon as={glyph} size={16} />
        </button>
      ) : (
        label
      )}
    </TableHead>
  );
}

function DataTableRow({ density, selected, children }: { density: 'comfortable' | 'dense'; selected: boolean; children: ReactNode }) {
  return (
    <TableRow data-selected={selected} className={density === 'dense' ? 'min-h-8' : 'min-h-12'}>
      {children}
    </TableRow>
  );
}

function DataTableCell(props: ComponentProps<typeof TableCell>) {
  return <TableCell {...props} />;
}

function DataTableRowActions({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex items-center justify-end gap-2', className)} {...props} />;
}

export const DataTable = Object.assign(DataTableRoot, {
  Toolbar: DataTableToolbar,
  Header: DataTableHeader,
  Row: DataTableRow,
  Cell: DataTableCell,
  Pagination: DataTablePagination,
  Empty: DataTableEmpty,
  RowActions: DataTableRowActions,
});
