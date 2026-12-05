import { useSessionUser } from '@/entities/session';
import { initialsOf } from '@/shared/lib/format';
import { LogOutButton } from '@/features/auth/log-out';
import { Avatar, AvatarFallback } from '@/shared/ui/avatar';
import { Skeleton } from '@/shared/ui/skeleton';

/** Who is logged in to the admin console, with a log out action. Sits at the foot of the sidebar. */
export function AdminAccount() {
  const { status, user } = useSessionUser();

  if (status === 'loading') {
    return <Skeleton aria-hidden="true" className="h-10 w-full" />;
  }
  if (user?.kind !== 'admin') return null;

  return (
    <div className="flex flex-col gap-2 border-t border-sidebar-border px-3 py-3 md:mt-auto">
      <div className="flex min-w-0 items-center gap-2">
        <Avatar size="sm">
          <AvatarFallback>{initialsOf(user.name)}</AvatarFallback>
        </Avatar>
        <div className="flex min-w-0 flex-col text-sm leading-tight">
          <span className="truncate font-medium">{user.name}</span>
          <span className="truncate text-xs text-muted-foreground">{user.email}</span>
        </div>
      </div>
      <LogOutButton kind="admin" className="justify-start" />
    </div>
  );
}
