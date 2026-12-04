import { useState } from 'react';
import { InfoIcon } from 'lucide-react';
import {
  AUDIT_ACTOR_LABELS,
  AUDIT_CATEGORY_LABELS,
  AUDIT_OUTCOME_LABELS,
  AUDIT_TARGET_LABELS,
  AuditMetadata,
  auditActionLabel,
  type AdminAuditEntry,
} from '@/entities/audit';
import { formatDateTime } from '@/shared/lib/format-date';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/shared/ui/dialog';

/** Opens one audit row: who did what to what and when, and the row's metadata with before and after values. */
export function AuditDetailsDialog({ entry }: { entry: AdminAuditEntry }) {
  const [open, setOpen] = useState(false);
  const title = auditActionLabel(entry.action);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={`Open the details of ${title} at ${formatDateTime(entry.occurredAt)}`}
        >
          <InfoIcon aria-hidden="true" />
          Details
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {AUDIT_CATEGORY_LABELS[entry.category]} · {AUDIT_OUTCOME_LABELS[entry.outcome]} ·{' '}
            {formatDateTime(entry.occurredAt)}
          </DialogDescription>
        </DialogHeader>
        <dl className="grid gap-x-4 gap-y-1.5 text-sm sm:grid-cols-[auto_1fr]">
          <dt className="text-muted-foreground">Action</dt>
          <dd className="font-mono text-xs break-all">{entry.action}</dd>
          <dt className="text-muted-foreground">Actor</dt>
          <dd className="break-words">
            {AUDIT_ACTOR_LABELS[entry.actor.type]}
            {entry.actor.label && entry.actor.label !== AUDIT_ACTOR_LABELS[entry.actor.type]
              ? `: ${entry.actor.label}`
              : ''}
            {entry.actor.id ? (
              <span className="block font-mono text-xs text-muted-foreground">
                {entry.actor.id}
              </span>
            ) : null}
          </dd>
          <dt className="text-muted-foreground">Target</dt>
          <dd className="break-words">
            {entry.target ? (
              <>
                {AUDIT_TARGET_LABELS[entry.target.type]}
                <span className="block font-mono text-xs text-muted-foreground">
                  {entry.target.id}
                </span>
              </>
            ) : (
              'None'
            )}
          </dd>
          <dt className="text-muted-foreground">Request</dt>
          <dd className="font-mono text-xs break-all">{entry.requestId ?? '—'}</dd>
        </dl>
        <hr />
        <AuditMetadata metadata={entry.metadata} />
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Close
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
