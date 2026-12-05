import {
  ChevronDownIcon,
  CreditCardIcon,
  LayoutDashboardIcon,
  LogOutIcon,
  PackageIcon,
  Undo2Icon,
  UserRoundIcon,
} from 'lucide-react';
import { NavLink } from 'react-router';
import { useSessionUser } from '@/entities/session';
import { initialsOf } from '@/shared/lib/format';
import { LogOutFailure, useLogOut } from '@/features/auth/log-out';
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

/**
 * The right end of the storefront header: a login link for a visitor, the person's name with a
 * menu (account, log out) for someone logged in. If the answer cannot be loaded it falls back to
 * the login link, which always works.
 */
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
          <ChevronDownIcon className="size-3.5 text-muted-foreground" aria-hidden="true" />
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
            <DropdownMenuItem asChild>
              <NavLink to={routePaths.accountOrders}>
                <PackageIcon aria-hidden="true" />
                My orders
              </NavLink>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <NavLink to={routePaths.accountPayments}>
                <CreditCardIcon aria-hidden="true" />
                My payments
              </NavLink>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <NavLink to={routePaths.accountRefunds}>
                <Undo2Icon aria-hidden="true" />
                My refunds
              </NavLink>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <NavLink to={routePaths.accountInfo}>
                <UserRoundIcon aria-hidden="true" />
                Account info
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
            // Keep the menu open so a failure can be shown right where the person clicked.
            event.preventDefault();
            logOut.mutate();
          }}
        >
          <LogOutIcon aria-hidden="true" />
          Log out
        </DropdownMenuItem>
        {logOut.isError ? <LogOutFailure className="px-1.5 py-1" /> : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
