import { createColumnHelper } from '@tanstack/react-table';
import { orderReference } from '@fena-test-task/shared';
import {
  AUDIT_ACTOR_LABELS,
  AUDIT_CATEGORY_LABELS,
  AUDIT_OUTCOME_LABELS,
  AUDIT_TARGET_LABELS,
  auditActionLabel,
  type AdminAuditEntry,
} from '@/entities/audit';
import { DateTime } from '@/shared/ui/date-time';
import { TextLink } from '@/shared/ui/text-link';
import { Badge } from '@/shared/ui/badge';
import { auditActorPath, auditTargetPath } from '../lib/target-link';
import { AuditDetailsDialog } from './audit-details-dialog';

const column = createColumnHelper<AdminAuditEntry>();

const ACTOR_ID_CHARS = 8;
const TARGET_ID_CHARS = 18;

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
      const name = actor.label ?? AUDIT_ACTOR_LABELS[actor.type];
      const path = auditActorPath(actor);
      return (
        <div className="flex min-w-36 flex-col">
          {path ? (
            <TextLink to={path} label={`Audit log of ${name}`} className="w-fit">
              {name}
            </TextLink>
          ) : (
            <span>{name}</span>
          )}
          {actor.id ? (
            <span className="font-mono text-xs break-all text-muted-foreground">
              {actor.id.slice(0, ACTOR_ID_CHARS)}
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
      const path = auditTargetPath(target);
      const kind = AUDIT_TARGET_LABELS[target.type];
      const reference =
        target.type === 'order' ? orderReference(target.id) : target.id.slice(0, TARGET_ID_CHARS);
      return (
        <div className="flex flex-col">
          <span>{kind}</span>
          {path ? (
            <TextLink
              to={path}
              label={`Open ${kind.toLowerCase()} ${reference}`}
              className="w-fit font-mono text-xs"
            >
              {reference}
            </TextLink>
          ) : (
            <span className="font-mono text-xs break-all text-muted-foreground">{reference}</span>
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
