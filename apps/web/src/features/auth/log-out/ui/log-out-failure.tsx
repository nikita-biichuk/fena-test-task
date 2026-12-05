import { cn } from '@/shared/lib/utils';

/** So nobody walks away from a live session thinking it ended. */
export function LogOutFailure({ className }: { className?: string }) {
  return (
    <p role="alert" className={cn('text-xs text-destructive', className)}>
      We could not log you out. Try again.
    </p>
  );
}
