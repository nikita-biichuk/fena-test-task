import { Link, useLocation } from 'react-router';
import { useSessionUser } from '@/entities/session';
import { routePaths } from '@/shared/config';
import { Button } from '@/shared/ui/button';

const LINK_CLASS =
  'hidden aria-[current=page]:border-b-2 aria-[current=page]:border-b-primary-indicator aria-[current=page]:bg-secondary aria-[current=page]:font-semibold aria-[current=page]:text-secondary-foreground sm:inline-flex';

/** Account and Orders for a logged in customer; on a phone the account menu carries them instead. */
export function AccountLinks() {
  const { user } = useSessionUser();
  const { pathname } = useLocation();
  if (user?.kind !== 'customer') return null;

  const inAccount =
    pathname === routePaths.account || pathname.startsWith(`${routePaths.account}/`);
  const inOrders =
    pathname === routePaths.accountOrders || pathname.startsWith(`${routePaths.accountOrders}/`);

  return (
    <>
      <Button asChild variant="ghost" size="sm" className={LINK_CLASS}>
        <Link to={routePaths.account} aria-current={inAccount && !inOrders ? 'page' : undefined}>
          Account
        </Link>
      </Button>
      <Button asChild variant="ghost" size="sm" className={LINK_CLASS}>
        <Link to={routePaths.accountOrders} aria-current={inOrders ? 'page' : undefined}>
          Orders
        </Link>
      </Button>
    </>
  );
}
