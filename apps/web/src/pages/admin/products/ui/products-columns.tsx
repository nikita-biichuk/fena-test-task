import { createColumnHelper } from '@tanstack/react-table';
import { formatMoney, type AdminProduct, type ProductCategory } from '@fena-test-task/shared';
import { ProductIcon } from '@/entities/product';
import { PRODUCT_CATEGORY_LABELS, adminLinks } from '@/shared/config';
import { DateTime } from '@/shared/ui/date-time';
import { Badge } from '@/shared/ui/badge';
import { MoreLinksMenu } from '@/shared/ui/more-links-menu';
import { EditProductDialog } from './edit-product-dialog';

const column = createColumnHelper<AdminProduct>();

export const PRODUCT_COLUMNS = [
  column.accessor('name', {
    header: 'Product',
    enableSorting: true,
    cell: (info) => (
      <div className="flex min-w-48 items-center gap-3">
        <ProductIcon
          icon={info.row.original.icon}
          category={info.row.original.category}
          className="size-9"
        />
        <div className="flex flex-col">
          <span className="font-medium">{info.getValue()}</span>
          <span className="line-clamp-2 text-xs text-muted-foreground">
            {info.row.original.shortDescription}
          </span>
        </div>
      </div>
    ),
  }),
  column.accessor('category', {
    header: 'Category',
    enableSorting: true,
    cell: (info) =>
      info.getValue() ? (
        PRODUCT_CATEGORY_LABELS[info.getValue() as ProductCategory]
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
    cell: (info) => <DateTime value={info.getValue()} />,
  }),
  column.display({
    id: 'actions',
    header: 'Action',
    cell: (info) => (
      <div className="flex flex-wrap gap-2">
        <EditProductDialog product={info.row.original} />
        <MoreLinksMenu
          label={`More actions for ${info.row.original.name}`}
          items={[
            {
              label: 'View orders',
              to: adminLinks.orders({ productId: info.row.original.id }),
            },
          ]}
        />
      </div>
    ),
  }),
];
