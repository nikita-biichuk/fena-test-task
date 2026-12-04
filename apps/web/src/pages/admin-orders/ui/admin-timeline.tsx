import type { AdminAuditEntry } from '@fena-test-task/shared';
import { AuditMetadata, auditActionLabel } from '@/entities/audit';
import { formatDateTime } from '@/shared/lib/format-date';
import { Badge } from '@/shared/ui/badge';

/**
 * The full timeline of an order for an admin: every audited step in order, with who did it, the
 * outcome, and the details of the row (including before and after values) one click away.
 */
export function AdminTimeline({ entries }: { entries: readonly AdminAuditEntry[] }) {
  if (entries.length === 0) {
    return <p className="text-sm text-muted-foreground">Nothing was recorded for this order.</p>;
  }
  return (
    <ol aria-label="Order timeline" className="flex flex-col">
      {entries.map((entry, index) => (
        <li key={entry.id} className="relative flex gap-3 pb-5 last:pb-0">
          {index < entries.length - 1 ? (
            <span
              aria-hidden="true"
              className="absolute top-5 bottom-0 left-[0.4rem] w-px bg-border"
            />
          ) : null}
          <span
            aria-hidden="true"
            className="z-10 mt-1.5 size-2.5 shrink-0 rounded-full border-2 border-foreground bg-background"
          />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-medium">{auditActionLabel(entry.action)}</p>
              {entry.outcome === 'failure' ? <Badge variant="destructive">Failure</Badge> : null}
            </div>
            <p className="text-xs text-muted-foreground">
              <time dateTime={entry.occurredAt} className="tabular-nums">
                {formatDateTime(entry.occurredAt)}
              </time>{' '}
              · by{' '}
              {entry.actor.label ??
                `${entry.actor.type}${entry.actor.id ? ` ${entry.actor.id.slice(0, 8)}` : ''}`}
            </p>
            <details className="text-sm">
              <summary className="w-fit cursor-pointer rounded-sm text-xs text-muted-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
                Details
                <span className="sr-only"> of {auditActionLabel(entry.action)}</span>
              </summary>
              <div className="mt-2 rounded-lg border p-3">
                <AuditMetadata metadata={entry.metadata} />
              </div>
            </details>
          </div>
        </li>
      ))}
    </ol>
  );
}
