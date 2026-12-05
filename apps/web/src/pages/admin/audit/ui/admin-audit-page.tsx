import { ClipboardListIcon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import {
  AUDIT_ACTOR_LABELS,
  AUDIT_ACTOR_TYPES,
  AUDIT_CATEGORIES,
  AUDIT_CATEGORY_LABELS,
  AUDIT_OUTCOMES,
  AUDIT_OUTCOME_LABELS,
  AUDIT_TARGET_LABELS,
  AUDIT_TARGET_TYPES,
} from '@/entities/audit';
import {
  AdminListView,
  AdminPageHeader,
  DateRangeFilter,
  ListFilters,
  SelectFilter,
} from '@/widgets/admin-layout';
import { useListParams } from '@/shared/lib/use-list-params';
import { DataTable } from '@/shared/ui/data-table';
import { adminAuditQueries } from '../api/admin-audit-queries';
import { AUDIT_LIST } from '../model/list-config';
import { AUDIT_COLUMNS } from './audit-columns';
import { IdFilter } from './id-filter';

/**
 * `/admin/audit`: the append only log of what happened. Filter by category, outcome, actor, target and
 * date, flip the time order, page, and open a row to read its metadata (before and after values of an
 * edit, the reason of a failure). The server filters and pages.
 */
export function AdminAuditPage() {
  const list = useListParams(AUDIT_LIST);
  const audit = useQuery(adminAuditQueries.list(list.query));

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
        <SelectFilter
          label="Category"
          anyLabel="Any category"
          value={values.category}
          onChange={(value) => setFilter('category', value)}
          options={AUDIT_CATEGORIES.map((category) => ({
            value: category,
            label: AUDIT_CATEGORY_LABELS[category],
          }))}
        />
        <SelectFilter
          label="Outcome"
          anyLabel="Any outcome"
          value={values.outcome}
          onChange={(value) => setFilter('outcome', value)}
          options={AUDIT_OUTCOMES.map((outcome) => ({
            value: outcome,
            label: AUDIT_OUTCOME_LABELS[outcome],
          }))}
        />
        <SelectFilter
          label="Actor type"
          anyLabel="Any actor"
          value={values.actorType}
          onChange={(value) => setFilter('actorType', value)}
          options={AUDIT_ACTOR_TYPES.map((type) => ({
            value: type,
            label: AUDIT_ACTOR_LABELS[type],
          }))}
        />
        <IdFilter
          label="Actor ID"
          placeholder="Full actor ID"
          value={values.actorId}
          onCommit={(value) => setFilter('actorId', value)}
        />
        <SelectFilter
          label="Target type"
          anyLabel="Any target"
          value={values.targetType}
          onChange={(value) => setFilter('targetType', value)}
          options={AUDIT_TARGET_TYPES.map((type) => ({
            value: type,
            label: AUDIT_TARGET_LABELS[type],
          }))}
        />
        <IdFilter
          label="Target ID"
          placeholder="Full target ID"
          value={values.targetId}
          onCommit={(value) => setFilter('targetId', value)}
        />
        <DateRangeFilter
          fromLabel="From"
          toLabel="To"
          from={values.from}
          to={values.to}
          setFilter={setFilter}
        />
      </ListFilters>

      <AdminListView
        query={audit}
        noun="audit rows"
        icon={ClipboardListIcon}
        emptyTitle="Nothing recorded yet"
        emptyHint="Rows appear as people use the shop and the admin."
        filtered={list.hasFilters}
        onCursor={list.setCursor}
      >
        {(items) => (
          <DataTable
            label="Audit log"
            columns={AUDIT_COLUMNS}
            data={items}
            minWidth="52rem"
            sort={{ id: list.sort, dir: list.dir, onSort: list.toggleSort }}
          />
        )}
      </AdminListView>
    </div>
  );
}
