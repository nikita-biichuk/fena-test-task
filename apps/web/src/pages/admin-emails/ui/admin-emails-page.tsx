import { useMemo } from 'react';
import {
  CircleCheckIcon,
  Loader2Icon,
  MailCheckIcon,
  RotateCcwIcon,
  TriangleAlertIcon,
} from 'lucide-react';
import { createColumnHelper } from '@tanstack/react-table';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { EMAIL_TYPES, type AdminFailedEmail } from '@fena-test-task/shared';
import { orderReference } from '@/entities/order';
import { AdminListView, AdminPageHeader, FilterField, ListFilters } from '@/widgets/admin-layout';
import { isApiError } from '@/shared/api';
import { EMAIL_TYPE_LABELS, adminOrderPath } from '@/shared/config';
import { formatAge, formatDateTime } from '@/shared/lib/format-date';
import { useListParams } from '@/shared/lib/use-list-params';
import { Alert, AlertDescription } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import { DataTable } from '@/shared/ui/data-table';
import { NativeSelect } from '@/shared/ui/native-select';
import { adminEmailQueries } from '../api/admin-emails-queries';
import { useRetryEmail } from '../api/retry-email-mutation';
import { EMAIL_LIST } from '../model/list-config';

const column = createColumnHelper<AdminFailedEmail>();

/**
 * `/admin/emails`: the emails that ran out of attempts. The list is read from the outbox table, so
 * it is still true after a Redis flush. Retry puts a row back in line: it is sent again, with the
 * same content, once email works.
 */
export function AdminEmailsPage() {
  const list = useListParams<
    (typeof EMAIL_LIST.sorts)[number],
    (typeof EMAIL_LIST.filters)[number]
  >({
    ...EMAIL_LIST,
    sorts: EMAIL_LIST.sorts,
    filters: EMAIL_LIST.filters,
  });
  const emails = useQuery(adminEmailQueries.list(list.query));
  const retry = useRetryEmail();

  const columns = useMemo(
    () => [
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
        cell: (info) => <span className="break-all">{info.getValue()}</span>,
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
              {pending ? (
                <Loader2Icon className="animate-spin" aria-hidden="true" />
              ) : (
                <RotateCcwIcon aria-hidden="true" />
              )}
              Retry
            </Button>
          );
        },
      }),
    ],
    [retry],
  );

  const { values, setFilter } = list;
  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Failed emails"
        description="Emails that could not be sent after every attempt. Payment and orders were never affected. Retry sends the same content again."
      />

      <div aria-live="polite" className="empty:hidden">
        {retry.isSuccess ? (
          <Alert>
            <CircleCheckIcon aria-hidden="true" />
            <AlertDescription>
              Queued again. The worker sends it within a few seconds. If it fails again it comes
              back here.
            </AlertDescription>
          </Alert>
        ) : null}
        {retry.isError ? (
          <Alert variant="destructive" role="alert">
            <TriangleAlertIcon aria-hidden="true" />
            <AlertDescription>
              {isApiError(retry.error, 'CONFLICT')
                ? 'This email is not failed any more, so there was nothing to retry. The list was refreshed.'
                : isApiError(retry.error) && retry.error.status === 404
                  ? 'This email no longer exists.'
                  : 'The retry did not go through. Try again in a moment.'}
            </AlertDescription>
          </Alert>
        ) : null}
      </div>

      <ListFilters
        label="Filter failed emails"
        hasFilters={list.hasFilters}
        onClear={list.clearFilters}
      >
        <FilterField label="Email type">
          {(id) => (
            <NativeSelect
              id={id}
              value={values.type ?? ''}
              onChange={(event) => setFilter('type', event.target.value || undefined)}
            >
              <option value="">Any type</option>
              {EMAIL_TYPES.map((type) => (
                <option key={type} value={type}>
                  {EMAIL_TYPE_LABELS[type]}
                </option>
              ))}
            </NativeSelect>
          )}
        </FilterField>
      </ListFilters>

      <AdminListView
        query={emails}
        noun="emails"
        icon={MailCheckIcon}
        emptyTitle="No failed emails"
        emptyHint="Every email was delivered, or is still waiting its turn. Failures appear here."
        filtered={list.hasFilters}
        onPage={list.setPage}
      >
        {(data) => (
          <DataTable
            label="Failed emails"
            columns={columns}
            data={data.emails}
            minWidth="52rem"
            sort={{ id: list.sort, dir: list.dir, onSort: list.toggleSort }}
          />
        )}
      </AdminListView>
    </div>
  );
}
