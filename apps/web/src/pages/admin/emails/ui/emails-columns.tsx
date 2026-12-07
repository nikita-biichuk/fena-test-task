import { createColumnHelper } from '@tanstack/react-table';
import { RotateCcwIcon } from 'lucide-react';
import { Link } from 'react-router';
import { orderReference, type AdminFailedEmail } from '@fena-test-task/shared';
import { CustomerLink } from '@/entities/customer';
import { EMAIL_TYPE_LABELS, adminOrderPath } from '@/shared/config';
import { formatAge, formatDateTime } from '@/shared/lib/time';
import { Button } from '@/shared/ui/button';
import { Spinner } from '@/shared/ui/spinner';
import type { useRetryEmail } from '../api/retry-email-mutation';

const column = createColumnHelper<AdminFailedEmail>();

/** The failed emails table columns; the action column needs the page's retry mutation. */
export function emailColumns(retry: ReturnType<typeof useRetryEmail>) {
  return [
    column.accessor('type', {
      header: 'Email',
      cell: (info) => (
        <div className="flex flex-col">
          <span className="font-medium">{EMAIL_TYPE_LABELS[info.getValue()]}</span>
          {info.row.original.target?.type === 'order' ? (
            <Link
              to={adminOrderPath(info.row.original.target.id)}
              className="text-xs text-muted-foreground underline-offset-4 hover:underline focus-visible:underline"
            >
              Order {orderReference(info.row.original.target.id)}
            </Link>
          ) : null}
        </div>
      ),
    }),
    column.accessor('to', {
      header: 'To',
      cell: (info) => {
        const { customerId } = info.row.original;
        return customerId ? (
          <CustomerLink customerId={customerId} text={info.getValue()} className="break-all" />
        ) : (
          <span className="break-all">{info.getValue()}</span>
        );
      },
    }),
    column.accessor('attempts', { header: 'Attempts', enableSorting: true }),
    column.accessor('lastError', {
      header: 'Last error',
      cell: (info) => (
        <span className="block max-w-prose break-words text-destructive">
          {info.getValue() ?? 'No error was recorded.'}
        </span>
      ),
    }),
    column.accessor('failedAt', {
      header: 'Failed',
      enableSorting: true,
      cell: (info) =>
        info.getValue() ? (
          <time
            dateTime={info.getValue() ?? ''}
            title={formatDateTime(info.getValue() ?? '')}
            className="whitespace-nowrap tabular-nums"
          >
            {formatAge(info.getValue() ?? '')} ago
          </time>
        ) : (
          '—'
        ),
    }),
    column.display({
      id: 'actions',
      header: 'Action',
      cell: (info) => {
        const row = info.row.original;
        const pending = retry.isPending && retry.variables === row.id;
        return (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={retry.isPending}
            aria-label={`Retry the ${EMAIL_TYPE_LABELS[row.type].toLowerCase()} to ${row.to}`}
            onClick={() => retry.mutate(row.id)}
          >
            {pending ? <Spinner /> : <RotateCcwIcon aria-hidden="true" />}
            Retry
          </Button>
        );
      },
    }),
  ];
}
