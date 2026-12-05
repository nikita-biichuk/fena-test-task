import { createColumnHelper } from '@tanstack/react-table';
import { OrderLink } from '@/entities/order';
import {
  AUDIT_ACTOR_LABELS,
  AUDIT_CATEGORY_LABELS,
  AUDIT_OUTCOME_LABELS,
  AUDIT_TARGET_LABELS,
  auditActionLabel,
  type AdminAuditEntry,
} from '@/entities/audit';
import { DateTime } from '@/shared/ui/date-time';
import { Badge } from '@/shared/ui/badge';
import { AuditDetailsDialog } from './audit-details-dialog';

const column = createColumnHelper<AdminAuditEntry>();

/** The columns of the audit table. */
export const AUDIT_COLUMNS = [
  column.accessor('occurredAt', {
    header: 'Time',
    enableSorting: true,
    cell: (info) => <DateTime value={info.getValue()} />,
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
            <OrderLink
              orderId={target.id}
              className="w-fit text-xs underline-offset-4 hover:underline focus-visible:underline"
            />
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
];
