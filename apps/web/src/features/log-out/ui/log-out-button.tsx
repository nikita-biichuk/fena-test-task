import { LogOutIcon } from 'lucide-react';
import type { AuthKind } from '@/entities/session';
import { Button } from '@/shared/ui/button';
import { useLogOut } from '../api/log-out-mutation';
import { LogOutFailure } from './log-out-failure';

interface LogOutButtonProps {
  kind: AuthKind;
  className?: string;
}

/** A button that logs the current person out. */
export function LogOutButton({ kind, className }: LogOutButtonProps) {
  const logOut = useLogOut(kind);
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className={className}
        disabled={logOut.isPending}
        onClick={() => {
          logOut.mutate();
        }}
      >
        <LogOutIcon aria-hidden="true" />
        Log out
      </Button>
      {logOut.isError ? <LogOutFailure className="px-2 text-xs text-destructive" /> : null}
    </>
  );
}
