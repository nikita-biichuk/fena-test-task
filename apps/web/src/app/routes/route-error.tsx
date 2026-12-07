import { useEffect } from 'react';
import { RefreshCwIcon, TriangleAlertIcon } from 'lucide-react';
import {
  isRouteErrorResponse,
  NavLink,
  useLocation,
  useNavigate,
  useNavigation,
  useRouteError,
} from 'react-router';
import { NotFoundPage } from '@/pages/not-found';
import { NeedHelp } from '@/entities/support';
import { isAdminPath, routePaths } from '@/shared/config';
import { Button } from '@/shared/ui/button';
import { StatePanel } from '@/shared/ui/state-panel';

/** What a route shows when it throws: a 404 response is the not found page, anything else the error page. */
function RouteError({ fullPage }: { fullPage: boolean }) {
  const error = useRouteError();
  const navigate = useNavigate();
  const location = useLocation();
  const navigation = useNavigation();

  useEffect(() => {
    // The page never shows the error itself; developers get it in the console.
    if (import.meta.env.DEV) console.error(error);
  }, [error]);

  if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundPage />;

  // Going to the same address again runs the loaders and renders the page from scratch, which
  // clears the error; revalidating alone does nothing for a route that has no loader.
  const busy = navigation.state !== 'idle';
  const inAdmin = isAdminPath(location.pathname);
  return (
    <div className={fullPage ? 'mx-auto flex min-h-svh w-full max-w-5xl items-center px-4' : ''}>
      <title>Something went wrong · Fena Test Task</title>
      <StatePanel
        role="alert"
        size="page"
        tone="destructive"
        icon={TriangleAlertIcon}
        title="Something went wrong"
        className={fullPage ? 'w-full' : undefined}
        actions={
          <>
            <Button
              type="button"
              disabled={busy}
              onClick={() => void navigate(location, { replace: true, state: location.state })}
            >
              <RefreshCwIcon aria-hidden="true" />
              Try again
            </Button>
            <Button asChild variant="outline">
              <NavLink to={inAdmin ? routePaths.admin : routePaths.storefront}>Go home</NavLink>
            </Button>
          </>
        }
      >
        An unexpected error stopped this page. Your data is safe. Try again, or go back to the{' '}
        {inAdmin ? 'admin dashboard' : 'shop'}.
        <NeedHelp className="mt-2" />
      </StatePanel>
    </div>
  );
}

/** The error page of the whole app, used when no layout is left to show it in. */
export function RootErrorBoundary() {
  return <RouteError fullPage />;
}

/** The error page of one area, shown inside its layout so the navigation stays. */
export function AreaErrorBoundary() {
  return <RouteError fullPage={false} />;
}
