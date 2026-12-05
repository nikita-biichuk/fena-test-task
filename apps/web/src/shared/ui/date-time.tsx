import { formatDateTime } from '@/shared/lib/format-date';

/** A date and time as a `<time>` that does not wrap, with its figures lined up in a column. */
export function DateTime({ value }: { value: string }) {
  return (
    <time dateTime={value} className="whitespace-nowrap tabular-nums">
      {formatDateTime(value)}
    </time>
  );
}
