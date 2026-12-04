import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon } from 'lucide-react';
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type RowData,
} from '@tanstack/react-table';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

/** What the table knows about the server's sort: the sorted column ID, the direction, and the click handler. */
export interface DataTableSort {
  id: string;
  dir: 'asc' | 'desc';
  onSort: (columnId: string) => void;
}

interface DataTableProps<T extends RowData> {
  /** The accessible name of the table. */
  label: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- a column list mixes value types
  columns: ColumnDef<T, any>[];
  data: readonly T[];
  /** Server side sort. A column is sortable when it has `enableSorting: true` and its ID is a sort the server knows. */
  sort?: DataTableSort;
  /** CSS min width of the table: below it the table scrolls inside its own container, never the page. */
  minWidth?: string;
  getRowId?: (row: T) => string;
}

/**
 * The shadcn data table pattern over TanStack Table. Paging, sorting and filtering happen on the
 * server (`manualSorting`, no client row models beyond the core one), so the table only renders the
 * rows it is given. A wide table scrolls inside its own container. A sortable header is a button and
 * its cell carries `aria-sort`.
 */
export function DataTable<T extends RowData>({
  label,
  columns,
  data,
  sort,
  minWidth = '40rem',
  getRowId,
}: DataTableProps<T>) {
  // TanStack Table returns functions the React Compiler cannot memoize, so this component opts out.
  'use no memo';

  // eslint-disable-next-line react-hooks/incompatible-library -- the component opts out of memoizing above
  const table = useReactTable({
    data: data as T[],
    columns,
    getCoreRowModel: getCoreRowModel(),
    manualSorting: true,
    manualPagination: true,
    // A column sorts only when it says so (its ID is a sort the server knows).
    defaultColumn: { enableSorting: false },
    ...(getRowId ? { getRowId } : {}),
  });

  return (
    <div className="rounded-xl bg-card ring-1 ring-foreground/10">
      <Table aria-label={label} style={{ minWidth }}>
        <TableHeader>
          {table.getHeaderGroups().map((group) => (
            <TableRow key={group.id} className="hover:bg-transparent">
              {group.headers.map((header) => {
                const sortable = header.column.getCanSort() && sort !== undefined;
                const active = sort?.id === header.column.id;
                const content = flexRender(header.column.columnDef.header, header.getContext());
                return (
                  <TableHead
                    key={header.id}
                    scope="col"
                    className="px-3"
                    aria-sort={
                      sortable
                        ? active
                          ? sort.dir === 'asc'
                            ? 'ascending'
                            : 'descending'
                          : 'none'
                        : undefined
                    }
                  >
                    {sortable ? (
                      <button
                        type="button"
                        className="-mx-1.5 inline-flex min-h-8 items-center gap-1 rounded-md px-1.5 font-medium outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
                        onClick={() => sort.onSort(header.column.id)}
                      >
                        {content}
                        {active ? (
                          sort.dir === 'asc' ? (
                            <ArrowUpIcon className="size-3.5" aria-hidden="true" />
                          ) : (
                            <ArrowDownIcon className="size-3.5" aria-hidden="true" />
                          )
                        ) : (
                          <ArrowUpDownIcon
                            className="size-3.5 text-muted-foreground"
                            aria-hidden="true"
                          />
                        )}
                        <span className="sr-only">
                          {active
                            ? `, sorted ${sort.dir === 'asc' ? 'ascending' : 'descending'}. Activate to reverse.`
                            : ', not sorted. Activate to sort.'}
                        </span>
                      </button>
                    ) : (
                      content
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.map((row) => (
            <TableRow key={row.id} className="align-top">
              {row.getVisibleCells().map((cell) => (
                <TableCell key={cell.id} className="px-3 py-3 align-top">
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
