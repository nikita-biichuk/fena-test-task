/** Tells the person a log out did not go through, so nobody walks away from a live session thinking it ended. */
export function LogOutFailure({ className }: { className?: string }) {
  return (
    <p role="alert" className={className ?? 'text-sm text-destructive'}>
      We could not log you out. Try again.
    </p>
  );
}
