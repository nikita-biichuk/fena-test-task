import { ClockIcon } from 'lucide-react';
import { createColumnHelper } from '@tanstack/react-table';
import { type AdminCustomer } from '@fena-test-task/shared';
import { COUNTRY_LABELS, adminLinks } from '@/shared/config';
import { pluralize } from '@/shared/lib/format';
import { CountLink } from '@/shared/ui/text-link';
import { DateTime } from '@/shared/ui/date-time';
import { Badge } from '@/shared/ui/badge';
import { CustomerActions } from './customer-actions';
import { CustomerStatusBadge } from './customer-status-badge';

const column = createColumnHelper<AdminCustomer>();

export const CUSTOMER_COLUMNS = [
  column.accessor('name', {
    header: 'Name',
    enableSorting: true,
    cell: (info) => <span className="font-medium">{info.getValue()}</span>,
  }),
  column.accessor('email', {
    header: 'Email',
    enableSorting: true,
    cell: (info) => <span className="break-all">{info.getValue()}</span>,
  }),
  column.accessor('status', {
    header: 'Status',
    cell: (info) => <CustomerStatusBadge customer={info.row.original} />,
  }),
  column.display({
    id: 'region',
    header: 'Delivery and currency',
    cell: (info) => (
      <div className="flex flex-col">
        <span>{COUNTRY_LABELS[info.row.original.deliveryCountry]}</span>
        <span className="text-xs text-muted-foreground">{info.row.original.orderCurrency}</span>
      </div>
    ),
  }),
  column.accessor('completedOrdersCount', {
    header: 'Completed orders',
    enableSorting: true,
    cell: (info) => (
      <CountLink
        count={info.getValue()}
        to={adminLinks.orders({ customerId: info.row.original.id, status: 'completed' })}
        label={`${pluralize(info.getValue(), 'completed order')} of ${info.row.original.name}`}
      />
    ),
  }),
  column.accessor('abandonedOrdersCount', {
    header: 'Expired orders',
    enableSorting: true,
    cell: (info) => (
      <CountLink
        count={info.getValue()}
        to={adminLinks.orders({ customerId: info.row.original.id, status: 'expired' })}
        label={`${pluralize(info.getValue(), 'abandoned order')} of ${info.row.original.name}`}
      />
    ),
  }),
  column.accessor('hasPendingOrder', {
    header: 'Pending order',
    cell: (info) =>
      info.getValue() ? (
        <Badge variant="warning">
          <ClockIcon aria-hidden="true" />
          Pending
        </Badge>
      ) : (
        <span className="text-muted-foreground">None</span>
      ),
  }),
  column.accessor('createdAt', {
    header: 'Joined',
    enableSorting: true,
    cell: (info) => <DateTime value={info.getValue()} className="whitespace-normal" />,
  }),
  column.display({
    id: 'actions',
    header: 'Action',
    cell: (info) => <CustomerActions customer={info.row.original} />,
  }),
];
