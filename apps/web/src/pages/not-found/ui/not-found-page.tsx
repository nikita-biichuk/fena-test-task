import { NavLink } from 'react-router';
import { routePaths } from '@/shared/config';
import { Button } from '@/shared/ui/button';

export function NotFoundPage() {
  return (
    <div className="flex flex-col items-start gap-4 py-12">
      <p className="text-sm font-medium text-muted-foreground">Error 404</p>
      <h1 className="text-3xl font-semibold tracking-tight">Page not found</h1>
      <p className="max-w-prose text-muted-foreground">
        The page you are looking for does not exist or has moved.
      </p>
      <Button asChild>
        <NavLink to={routePaths.storefront}>Back to the shop</NavLink>
      </Button>
    </div>
  );
}
