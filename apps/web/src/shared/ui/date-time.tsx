import { formatDateTime } from '@/shared/lib/time';
import { cn } from '@/shared/lib/utils';

/** A date and time that stays on one line, unless a crowded table lets it wrap (`whitespace-normal`). */
export function DateTime({ value, className }: { value: string; className?: string }) {
  return (
    <time dateTime={value} className={cn('whitespace-nowrap tabular-nums', className)}>
      {formatDateTime(value)}
    </time>
  );
}
