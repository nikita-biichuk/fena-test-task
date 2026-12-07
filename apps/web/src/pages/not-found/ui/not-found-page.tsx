import { CompassIcon } from 'lucide-react';
import { NavLink, useLocation } from 'react-router';
import { NeedHelp } from '@/entities/support';
import { isAdminPath, routePaths } from '@/shared/config';
import { Button } from '@/shared/ui/button';
import { StatePanel } from '@/shared/ui/state-panel';

/** The 404 page; a path under `/admin` also links back to the admin. */
export function NotFoundPage() {
  const { pathname } = useLocation();
  const inAdmin = isAdminPath(pathname);
  return (
    <>
      <title>Page not found · Fena Test Task</title>
      <StatePanel
        size="page"
        icon={CompassIcon}
        eyebrow="404"
        title="Page not found"
        actions={
          <>
            <Button asChild>
              <NavLink to={routePaths.storefront}>Back to the shop</NavLink>
            </Button>
            {inAdmin ? (
              <Button asChild variant="outline">
                <NavLink to={routePaths.admin}>Back to the admin</NavLink>
              </Button>
            ) : null}
          </>
        }
      >
        We could not find that page. The address may have a typo, or the page has moved. Nothing is
        wrong with your account or your orders.
        <NeedHelp className="mt-2" />
      </StatePanel>
    </>
  );
}
