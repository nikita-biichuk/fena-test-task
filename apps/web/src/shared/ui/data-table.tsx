import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon } from 'lucide-react';
import type { CSSProperties } from 'react';
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type RowData,
} from '@tanstack/react-table';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

interface DataTableSort {
  id: string;
  dir: 'asc' | 'desc';
  onSort: (columnId: string) => void;
}

interface DataTableProps<T extends RowData> {
  label: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- a column list mixes value types, and TanStack's own `columns` option is typed `any` for the same reason
  columns: ColumnDef<T, any>[];
  data: readonly T[];
  /** Sortable when `enableSorting: true` and its ID is a sort the server knows. */
  sort?: DataTableSort;
  /** Below it the table scrolls inside its own container, never the page. */
  minWidth?: string;
  /**
   * On a phone (below `sm`) each row becomes a card with the column title over each value, instead
   * of a table that scrolls sideways. Only for a table with no sortable column, whose header row
   * is hidden then.
   */
  stackOnPhone?: boolean;
  getRowId?: (row: T) => string;
}

/** Paging, sorting and filtering are the server's; a sortable header is a button with `aria-sort`. */
export function DataTable<T extends RowData>({
  label,
  columns,
  data,
  sort,
  minWidth = '40rem',
  stackOnPhone = false,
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
      <Table
        aria-label={label}
        // Display block drops the table semantics of the browser, so they are written out.
        {...(stackOnPhone
          ? { role: 'table', className: 'max-sm:block sm:min-w-(--table-min-width)' }
          : {})}
        style={stackOnPhone ? ({ '--table-min-width': minWidth } as CSSProperties) : { minWidth }}
      >
        <TableHeader {...(stackOnPhone ? { role: 'rowgroup', className: 'max-sm:hidden' } : {})}>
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
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="-mx-1.5 px-1.5 font-medium"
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
                      </Button>
                    ) : (
                      content
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody {...(stackOnPhone ? { role: 'rowgroup', className: 'max-sm:block' } : {})}>
          {table.getRowModel().rows.map((row) => (
            <TableRow
              key={row.id}
              className={cn('align-top', stackOnPhone && 'max-sm:block max-sm:px-3 max-sm:py-2')}
              {...(stackOnPhone ? { role: 'row' } : {})}
            >
              {row.getVisibleCells().map((cell) => {
                const title = cell.column.columnDef.header;
                return (
                  <TableCell
                    key={cell.id}
                    className={cn(
                      'px-3 py-3 align-top',
                      stackOnPhone && 'max-sm:flex max-sm:gap-3 max-sm:px-0 max-sm:py-2',
                    )}
                    {...(stackOnPhone ? { role: 'cell' } : {})}
                  >
                    {stackOnPhone && typeof title === 'string' ? (
                      <span className="w-20 shrink-0 text-xs font-medium text-muted-foreground sm:hidden">
                        {title}
                      </span>
                    ) : null}
                    <div className={stackOnPhone ? 'min-w-0 max-sm:flex-1' : undefined}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </div>
                  </TableCell>
                );
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
