import { PackageIcon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { PRODUCT_CATEGORIES } from '@fena-test-task/shared';
import {
  AdminListView,
  AdminPageHeader,
  FilterChips,
  idChip,
  ListFilters,
  SearchField,
  SelectFilter,
} from '@/widgets/admin-layout';
import { PRODUCT_CATEGORY_LABELS } from '@/shared/config';
import { useListParams } from '@/shared/lib/use-list-params';
import { DataTable } from '@/shared/ui/data-table';
import { adminProductQueries } from '../api/admin-products-queries';
import { PRODUCT_LIST } from '../model/list-config';
import { CreateProductDialog } from './create-product-dialog';
import { PRODUCT_COLUMNS } from './products-columns';

/** `/admin/products`: the catalog, with how many units pending orders hold (information only). */
export function AdminProductsPage() {
  const list = useListParams(PRODUCT_LIST);
  const products = useQuery(adminProductQueries.list(list.query));

  const { values, setFilter } = list;
  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Products"
        description="Add products and edit what the shop sells and how much of it. Stock you set is the number available now."
        actions={<CreateProductDialog />}
      />
      <ListFilters label="Filter products" hasFilters={list.hasFilters} onClear={list.clearFilters}>
        <SearchField
          label="Search by name"
          placeholder="Oak Coffee Table"
          value={values.search}
          onSearch={(value) => setFilter('search', value)}
        />
        <SelectFilter
          label="Category"
          anyLabel="Any category"
          value={values.category}
          onChange={(value) => setFilter('category', value)}
          options={[
            ...PRODUCT_CATEGORIES.map((category) => ({
              value: category,
              label: PRODUCT_CATEGORY_LABELS[category],
            })),
            { value: 'none', label: 'No category' },
          ]}
        />
        <SelectFilter
          label="Stock"
          anyLabel="Any stock level"
          value={values.stock}
          onChange={(value) => setFilter('stock', value)}
          options={[{ value: 'out', label: 'Out of stock' }]}
        />
      </ListFilters>
      <FilterChips chips={[idChip('product', 'id', list)]} />

      <AdminListView
        query={products}
        noun="products"
        icon={PackageIcon}
        emptyTitle="No products yet"
        emptyHint="Add the first product with New product."
        filtered={list.hasFilters}
        paging={list}
        columns={PRODUCT_COLUMNS}
        idFilters={['id']}
      >
        {(items) => (
          <DataTable
            label="Products"
            columns={PRODUCT_COLUMNS}
            data={items}
            minWidth="60rem"
            sort={{ id: list.sort, dir: list.dir, onSort: list.toggleSort }}
          />
        )}
      </AdminListView>
    </div>
  );
}
