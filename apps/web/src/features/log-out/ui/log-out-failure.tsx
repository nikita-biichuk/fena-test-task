import { cn } from '@/shared/lib/utils';

/** Tells the person a log out did not go through, so nobody walks away from a live session thinking it ended. */
export function LogOutFailure({ className }: { className?: string }) {
  return (
    <p role="alert" className={cn('text-xs text-destructive', className)}>
      We could not log you out. Try again.
    </p>
  );
}
