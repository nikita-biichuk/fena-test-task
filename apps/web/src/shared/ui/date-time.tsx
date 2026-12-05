import { formatDateTime } from '@/shared/lib/time';

export function DateTime({ value }: { value: string }) {
  return (
    <time dateTime={value} className="whitespace-nowrap tabular-nums">
      {formatDateTime(value)}
    </time>
  );
}
