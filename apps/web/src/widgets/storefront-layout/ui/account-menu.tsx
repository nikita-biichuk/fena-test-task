import {
  ChevronDownIcon,
  LayoutDashboardIcon,
  LogOutIcon,
  PackageIcon,
  SettingsIcon,
} from 'lucide-react';
import { NavLink } from 'react-router';
import { useSessionUser } from '@/entities/session';
import { initialsOf } from '@/shared/lib/format';
import { useLogOut } from '@/features/auth/log-out';
import { routePaths } from '@/shared/config';
import { Avatar, AvatarFallback } from '@/shared/ui/avatar';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu';
import { Skeleton } from '@/shared/ui/skeleton';

/** If the answer cannot be loaded it falls back to the login link, which always works. */
export function AccountMenu() {
  const { status, user } = useSessionUser();
  const logOut = useLogOut(user?.kind ?? 'customer');

  if (status === 'loading') {
    return (
      <div aria-hidden="true" className="flex h-8 items-center">
        <Skeleton className="h-7 w-24 rounded-lg" />
      </div>
    );
  }

  if (!user) {
    return (
      <Button asChild variant="outline" size="sm">
        <NavLink to={routePaths.login}>Log in</NavLink>
      </Button>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="gap-2 pr-1.5 pl-1"
          aria-label={`Account menu for ${user.name}`}
        >
          <Avatar size="sm">
            <AvatarFallback>{initialsOf(user.name)}</AvatarFallback>
          </Avatar>
          <span className="hidden max-w-32 truncate sm:inline" data-testid="account-name">
            {user.name}
          </span>
          <ChevronDownIcon className="size-3.5" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        <DropdownMenuLabel className="flex flex-col gap-1 font-normal">
          <span className="flex items-center gap-2 font-medium text-foreground">
            {user.name}
            {user.kind === 'admin' ? <Badge variant="secondary">Admin</Badge> : null}
          </span>
          <span className="truncate text-muted-foreground">{user.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {user.kind === 'customer' ? (
          <>
            <DropdownMenuItem asChild className="sm:hidden">
              <NavLink to={routePaths.account} end>
                <LayoutDashboardIcon aria-hidden="true" />
                Account
              </NavLink>
            </DropdownMenuItem>
            <DropdownMenuItem asChild className="sm:hidden">
              <NavLink to={routePaths.accountOrders}>
                <PackageIcon aria-hidden="true" />
                Orders
              </NavLink>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <NavLink to={routePaths.accountSettings}>
                <SettingsIcon aria-hidden="true" />
                Settings
              </NavLink>
            </DropdownMenuItem>
          </>
        ) : (
          <DropdownMenuItem asChild>
            <NavLink to={routePaths.admin}>
              <LayoutDashboardIcon aria-hidden="true" />
              Admin console
            </NavLink>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          disabled={logOut.isPending}
          onSelect={(event) => {
            event.preventDefault();
            logOut.mutate();
          }}
        >
          <LogOutIcon aria-hidden="true" />
          Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
