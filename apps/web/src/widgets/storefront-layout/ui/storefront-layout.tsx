import { NavLink, Outlet } from 'react-router';
import { routePaths } from '@/shared/config';
import { Button } from '@/shared/ui/button';

export function StorefrontLayout() {
  return (
    <div data-layout="storefront" className="flex min-h-svh flex-col">
      <header className="border-b bg-background">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between gap-4 px-4">
          <NavLink to={routePaths.storefront} className="text-xl font-semibold tracking-tight">
            Fena<span className="text-muted-foreground"> shop</span>
          </NavLink>
          <nav aria-label="Main" className="flex items-center gap-1">
            <Button asChild variant="ghost" size="sm">
              <NavLink to={routePaths.storefront} end>
                Products
              </NavLink>
            </Button>
            <Button asChild variant="outline" size="sm">
              <NavLink to={routePaths.admin}>Admin</NavLink>
            </Button>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:py-12">
        <Outlet />
      </main>
      <footer className="border-t">
        <p className="mx-auto w-full max-w-5xl px-4 py-6 text-sm text-muted-foreground">
          Fena storefront. Prices exclude VAT.
        </p>
      </footer>
    </div>
  );
}
