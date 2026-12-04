import { useMemo } from 'react';
import { ClipboardListIcon } from 'lucide-react';
import { createColumnHelper } from '@tanstack/react-table';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { orderReference } from '@/entities/order';
import {
  AUDIT_ACTOR_LABELS,
  AUDIT_ACTOR_TYPES,
  AUDIT_CATEGORIES,
  AUDIT_CATEGORY_LABELS,
  AUDIT_OUTCOMES,
  AUDIT_OUTCOME_LABELS,
  AUDIT_TARGET_LABELS,
  AUDIT_TARGET_TYPES,
  auditActionLabel,
  type AdminAuditEntry,
} from '@/entities/audit';
import { AdminListView, AdminPageHeader, FilterField, ListFilters } from '@/widgets/admin-layout';
import { adminOrderPath } from '@/shared/config';
import { formatDateTime } from '@/shared/lib/format-date';
import { useListParams } from '@/shared/lib/use-list-params';
import { Badge } from '@/shared/ui/badge';
import { DataTable } from '@/shared/ui/data-table';
import { Input } from '@/shared/ui/input';
import { NativeSelect } from '@/shared/ui/native-select';
import { adminAuditQueries } from '../api/admin-audit-queries';
import { AUDIT_LIST } from '../model/list-config';
import { AuditDetailsDialog } from './audit-details-dialog';

const column = createColumnHelper<AdminAuditEntry>();

/**
 * `/admin/audit`: the append only log of what happened. Filter by category, outcome, actor, target and
 * date, flip the time order, page, and open a row to read its metadata (before and after values of an
 * edit, the reason of a failure). The server filters and pages.
 */
export function AdminAuditPage() {
  const list = useListParams<
    (typeof AUDIT_LIST.sorts)[number],
    (typeof AUDIT_LIST.filters)[number]
  >({
    ...AUDIT_LIST,
    sorts: AUDIT_LIST.sorts,
    filters: AUDIT_LIST.filters,
  });
  const audit = useQuery(adminAuditQueries.list(list.query));

  const columns = useMemo(
    () => [
      column.accessor('occurredAt', {
        header: 'Time',
        enableSorting: true,
        cell: (info) => (
          <time dateTime={info.getValue()} className="whitespace-nowrap tabular-nums">
            {formatDateTime(info.getValue())}
          </time>
        ),
      }),
      column.accessor('action', {
        header: 'Action',
        cell: (info) => (
          <div className="flex min-w-40 flex-col items-start gap-1">
            <span className="font-medium">{auditActionLabel(info.getValue())}</span>
            <span className="text-xs text-muted-foreground">
              {AUDIT_CATEGORY_LABELS[info.row.original.category]}
            </span>
          </div>
        ),
      }),
      column.accessor('outcome', {
        header: 'Outcome',
        cell: (info) =>
          info.getValue() === 'failure' ? (
            <Badge variant="destructive">{AUDIT_OUTCOME_LABELS.failure}</Badge>
          ) : (
            <Badge variant="secondary">{AUDIT_OUTCOME_LABELS.success}</Badge>
          ),
      }),
      column.display({
        id: 'actor',
        header: 'Actor',
        cell: (info) => {
          const { actor } = info.row.original;
          return (
            <div className="flex min-w-36 flex-col">
              <span>{actor.label ?? AUDIT_ACTOR_LABELS[actor.type]}</span>
              {actor.id ? (
                <span className="font-mono text-xs break-all text-muted-foreground">
                  {actor.id.slice(0, 8)}
                </span>
              ) : null}
            </div>
          );
        },
      }),
      column.display({
        id: 'target',
        header: 'Target',
        cell: (info) => {
          const { target } = info.row.original;
          if (!target) return <span className="text-muted-foreground">None</span>;
          return (
            <div className="flex flex-col">
              <span>{AUDIT_TARGET_LABELS[target.type]}</span>
              {target.type === 'order' ? (
                <Link
                  to={adminOrderPath(target.id)}
                  className="w-fit text-xs underline-offset-4 hover:underline focus-visible:underline"
                  aria-label={`Open order ${orderReference(target.id)}`}
                >
                  {orderReference(target.id)}
                </Link>
              ) : (
                <span className="font-mono text-xs break-all text-muted-foreground">
                  {target.id.slice(0, 18)}
                </span>
              )}
            </div>
          );
        },
      }),
      column.display({
        id: 'details',
        header: 'Metadata',
        cell: (info) => <AuditDetailsDialog entry={info.row.original} />,
      }),
    ],
    [],
  );

  const { values, setFilter } = list;
  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Audit log"
        description="Every change and every important step, who did it, and when. Rows are never edited or deleted."
      />
      <ListFilters
        label="Filter the audit log"
        hasFilters={list.hasFilters}
        onClear={list.clearFilters}
      >
        <FilterField label="Category">
          {(id) => (
            <NativeSelect
              id={id}
              value={values.category ?? ''}
              onChange={(event) => setFilter('category', event.target.value || undefined)}
            >
              <option value="">Any category</option>
              {AUDIT_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {AUDIT_CATEGORY_LABELS[category]}
                </option>
              ))}
            </NativeSelect>
          )}
        </FilterField>
        <FilterField label="Outcome">
          {(id) => (
            <NativeSelect
              id={id}
              value={values.outcome ?? ''}
              onChange={(event) => setFilter('outcome', event.target.value || undefined)}
            >
              <option value="">Any outcome</option>
              {AUDIT_OUTCOMES.map((outcome) => (
                <option key={outcome} value={outcome}>
                  {AUDIT_OUTCOME_LABELS[outcome]}
                </option>
              ))}
            </NativeSelect>
          )}
        </FilterField>
        <FilterField label="Actor type">
          {(id) => (
            <NativeSelect
              id={id}
              value={values.actorType ?? ''}
              onChange={(event) => setFilter('actorType', event.target.value || undefined)}
            >
              <option value="">Any actor</option>
              {AUDIT_ACTOR_TYPES.map((type) => (
                <option key={type} value={type}>
                  {AUDIT_ACTOR_LABELS[type]}
                </option>
              ))}
            </NativeSelect>
          )}
        </FilterField>
        <FilterField label="Actor ID">
          {(id) => (
            <Input
              id={id}
              key={`actor-${values.actorId ?? ''}`}
              defaultValue={values.actorId ?? ''}
              placeholder="Full actor ID"
              onBlur={(event) =>
                event.target.value.trim() !== (values.actorId ?? '') &&
                setFilter('actorId', event.target.value.trim() || undefined)
              }
              onKeyDown={(event) =>
                event.key === 'Enter' &&
                setFilter('actorId', event.currentTarget.value.trim() || undefined)
              }
            />
          )}
        </FilterField>
        <FilterField label="Target type">
          {(id) => (
            <NativeSelect
              id={id}
              value={values.targetType ?? ''}
              onChange={(event) => setFilter('targetType', event.target.value || undefined)}
            >
              <option value="">Any target</option>
              {AUDIT_TARGET_TYPES.map((type) => (
                <option key={type} value={type}>
                  {AUDIT_TARGET_LABELS[type]}
                </option>
              ))}
            </NativeSelect>
          )}
        </FilterField>
        <FilterField label="Target ID">
          {(id) => (
            <Input
              id={id}
              key={`target-${values.targetId ?? ''}`}
              defaultValue={values.targetId ?? ''}
              placeholder="Full target ID"
              onBlur={(event) =>
                event.target.value.trim() !== (values.targetId ?? '') &&
                setFilter('targetId', event.target.value.trim() || undefined)
              }
              onKeyDown={(event) =>
                event.key === 'Enter' &&
                setFilter('targetId', event.currentTarget.value.trim() || undefined)
              }
            />
          )}
        </FilterField>
        <FilterField label="From">
          {(id) => (
            <Input
              id={id}
              type="date"
              value={values.from ?? ''}
              max={values.to}
              onChange={(event) => setFilter('from', event.target.value || undefined)}
            />
          )}
        </FilterField>
        <FilterField label="To">
          {(id) => (
            <Input
              id={id}
              type="date"
              value={values.to ?? ''}
              min={values.from}
              onChange={(event) => setFilter('to', event.target.value || undefined)}
            />
          )}
        </FilterField>
      </ListFilters>

      <AdminListView
        query={audit}
        noun="audit rows"
        icon={ClipboardListIcon}
        emptyTitle="Nothing recorded yet"
        emptyHint="Rows appear as people use the shop and the admin."
        filtered={list.hasFilters}
        onPage={list.setPage}
      >
        {(data) => (
          <DataTable
            label="Audit log"
            columns={columns}
            data={data.entries}
            minWidth="52rem"
            sort={{ id: list.sort, dir: list.dir, onSort: list.toggleSort }}
          />
        )}
      </AdminListView>
    </div>
  );
}
