import { useMemo } from 'react';
import { PackageIcon } from 'lucide-react';
import { createColumnHelper } from '@tanstack/react-table';
import { useQuery } from '@tanstack/react-query';
import { PRODUCT_CATEGORIES, formatMoney, type AdminProduct } from '@fena-test-task/shared';
import {
  AdminListView,
  AdminPageHeader,
  FilterField,
  ListFilters,
  SearchField,
} from '@/widgets/admin-layout';
import { formatDateTime } from '@/shared/lib/format-date';
import { useListParams } from '@/shared/lib/use-list-params';
import { Badge } from '@/shared/ui/badge';
import { DataTable } from '@/shared/ui/data-table';
import { NativeSelect } from '@/shared/ui/native-select';
import { adminProductQueries } from '../api/admin-products-api';
import { PRODUCT_LIST } from '../model/list-config';
import { EditProductDialog } from './edit-product-dialog';

const column = createColumnHelper<AdminProduct>();

const CATEGORY_LABELS: Record<string, string> = {
  furniture: 'Furniture',
  electronics: 'Electronics',
};

/**
 * `/admin/products`: the catalog and its stock. Search by name, filter by category and by what is out of
 * stock, sort and page on the server. Edit details, prices and the absolute stock; the screen also shows
 * how many units pending orders hold, for information only.
 */
export function AdminProductsPage() {
  const list = useListParams<
    (typeof PRODUCT_LIST.sorts)[number],
    (typeof PRODUCT_LIST.filters)[number]
  >({
    ...PRODUCT_LIST,
    sorts: PRODUCT_LIST.sorts,
    ascendingFirst: PRODUCT_LIST.ascendingFirst,
    filters: PRODUCT_LIST.filters,
  });
  const products = useQuery(adminProductQueries.list(list.query));

  const columns = useMemo(
    () => [
      column.accessor('name', {
        header: 'Product',
        enableSorting: true,
        cell: (info) => (
          <div className="flex min-w-48 flex-col">
            <span className="font-medium">{info.getValue()}</span>
            <span className="line-clamp-2 text-xs text-muted-foreground">
              {info.row.original.shortDescription}
            </span>
          </div>
        ),
      }),
      column.accessor('category', {
        header: 'Category',
        enableSorting: true,
        cell: (info) =>
          info.getValue() ? (
            CATEGORY_LABELS[info.getValue() as string]
          ) : (
            <span className="text-muted-foreground">None</span>
          ),
      }),
      column.display({
        id: 'prices',
        header: 'Prices (excl. VAT)',
        cell: (info) => {
          const { gbpMinor, eurMinor } = info.row.original.priceList;
          return (
            <div className="flex flex-col tabular-nums">
              <span>{gbpMinor === undefined ? 'No GBP price' : formatMoney(gbpMinor, 'GBP')}</span>
              <span>{eurMinor === undefined ? 'No EUR price' : formatMoney(eurMinor, 'EUR')}</span>
            </div>
          );
        },
      }),
      column.accessor('inStock', {
        header: 'In stock',
        enableSorting: true,
        cell: (info) => (
          <div className="flex flex-col items-start gap-1">
            <span className="font-medium tabular-nums">{info.getValue()}</span>
            {info.getValue() <= 0 ? <Badge variant="destructive">Out of stock</Badge> : null}
          </div>
        ),
      }),
      column.accessor('heldByPendingOrders', {
        header: 'Held by pending orders',
        cell: (info) => <span className="tabular-nums">{info.getValue()}</span>,
      }),
      column.accessor('allowSellingWhenOutOfStock', {
        header: 'Sell when out of stock',
        cell: (info) =>
          info.getValue() ? (
            <Badge variant="secondary">Allowed</Badge>
          ) : (
            <span className="text-muted-foreground">No</span>
          ),
      }),
      column.accessor('updatedAt', {
        header: 'Updated',
        enableSorting: true,
        cell: (info) => (
          <time dateTime={info.getValue()} className="whitespace-nowrap tabular-nums">
            {formatDateTime(info.getValue())}
          </time>
        ),
      }),
      column.display({
        id: 'actions',
        header: 'Action',
        cell: (info) => <EditProductDialog product={info.row.original} />,
      }),
    ],
    [],
  );

  const { values, setFilter } = list;
  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Products"
        description="Edit what the shop sells and how much of it. Stock you set is the number available now."
      />
      <ListFilters label="Filter products" hasFilters={list.hasFilters} onClear={list.clearFilters}>
        <SearchField
          label="Search by name"
          placeholder="Oak Coffee Table"
          value={values.search}
          onSearch={(value) => setFilter('search', value)}
        />
        <FilterField label="Category">
          {(id) => (
            <NativeSelect
              id={id}
              value={values.category ?? ''}
              onChange={(event) => setFilter('category', event.target.value || undefined)}
            >
              <option value="">Any category</option>
              {PRODUCT_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {CATEGORY_LABELS[category]}
                </option>
              ))}
              <option value="none">No category</option>
            </NativeSelect>
          )}
        </FilterField>
        <FilterField label="Stock">
          {(id) => (
            <NativeSelect
              id={id}
              value={values.stock ?? ''}
              onChange={(event) => setFilter('stock', event.target.value || undefined)}
            >
              <option value="">Any stock level</option>
              <option value="out">Out of stock</option>
            </NativeSelect>
          )}
        </FilterField>
      </ListFilters>

      <AdminListView
        query={products}
        noun="products"
        icon={PackageIcon}
        emptyTitle="No products yet"
        emptyHint="Products come from the seed data. Run the seed to add some."
        filtered={list.hasFilters}
        onPage={list.setPage}
      >
        {(data) => (
          <DataTable
            label="Products"
            columns={columns}
            data={data.products}
            minWidth="60rem"
            sort={{ id: list.sort, dir: list.dir, onSort: list.toggleSort }}
          />
        )}
      </AdminListView>
    </div>
  );
}
