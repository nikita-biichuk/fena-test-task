import type { AdminAuditEntry } from '../model/types';

/** A value of a change as text: strings stay as they are, everything else is JSON. Long text keeps its line breaks. */
function show(value: unknown): string {
  if (value === null || value === undefined) return '—';
  return typeof value === 'string' ? value : JSON.stringify(value);
}

/**
 * The metadata of an audit row: the before and after of each changed field, then every other field
 * as plain text. Nothing is rendered as markup, so a value can never become HTML.
 */
export function AuditMetadata({ metadata }: { metadata: AdminAuditEntry['metadata'] }) {
  const { changes, ...rest } = metadata;
  const changeRows = Object.entries(changes ?? {});
  const restRows = Object.entries(rest);

  if (changeRows.length === 0 && restRows.length === 0) {
    return <p className="text-sm text-muted-foreground">This row has no metadata.</p>;
  }
  return (
    <div className="flex flex-col gap-4">
      {changeRows.length > 0 ? (
        <section aria-label="Changes" className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">Changes, before and after</h3>
          <ul className="flex flex-col gap-2">
            {changeRows.map(([field, change]) => (
              <li key={field} className="rounded-lg border bg-muted/40 p-3 text-sm">
                <p className="font-medium">{field}</p>
                <dl className="mt-1 grid gap-x-3 gap-y-1 sm:grid-cols-[auto_1fr]">
                  <dt className="text-muted-foreground">Before</dt>
                  <dd className="min-w-0 break-words whitespace-pre-wrap">{show(change.from)}</dd>
                  <dt className="text-muted-foreground">After</dt>
                  <dd className="min-w-0 break-words whitespace-pre-wrap">{show(change.to)}</dd>
                </dl>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {restRows.length > 0 ? (
        <section aria-label="Other details" className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">Details</h3>
          <dl className="grid gap-x-3 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
            {restRows.map(([key, value]) => (
              <div key={key} className="contents">
                <dt className="text-muted-foreground">{key}</dt>
                <dd className="min-w-0 break-words">{show(value)}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
    </div>
  );
}
