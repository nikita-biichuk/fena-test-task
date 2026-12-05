import { AuditMetadata, auditActionLabel, type AdminAuditEntry } from '@/entities/audit';
import { formatDateTime } from '@/shared/lib/time';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/shared/ui/collapsible';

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
            <Collapsible className="text-sm">
              <CollapsibleTrigger asChild>
                <Button type="button" variant="ghost" size="xs" className="text-muted-foreground">
                  Details
                  <span className="sr-only"> of {auditActionLabel(entry.action)}</span>
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent className="mt-2 rounded-lg border p-3">
                <AuditMetadata metadata={entry.metadata} />
              </CollapsibleContent>
            </Collapsible>
          </div>
        </li>
      ))}
    </ol>
  );
}
