import { NavLink, Outlet } from 'react-router';
import { routePaths } from '@/shared/config';
import { Button } from '@/shared/ui/button';
import { AccountMenu } from './account-menu';

export function StorefrontLayout() {
  return (
    <div data-layout="storefront" className="flex min-h-svh flex-col">
      <header className="border-b bg-background">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between gap-4 px-4">
          <NavLink to={routePaths.storefront} className="text-xl font-semibold tracking-tight">
            Fena<span className="text-muted-foreground"> shop</span>
          </NavLink>
          <div className="flex items-center gap-1">
            <nav aria-label="Main" className="flex items-center gap-1">
              <Button asChild variant="ghost" size="sm">
                <NavLink to={routePaths.storefront} end>
                  Products
                </NavLink>
              </Button>
            </nav>
            <AccountMenu />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:py-12">
        <Outlet />
      </main>
      <footer className="border-t">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-6 text-sm text-muted-foreground">
          <p>Fena storefront. Prices exclude VAT.</p>
          <NavLink
            to={routePaths.adminLogin}
            className="rounded-sm underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            Admin login
          </NavLink>
        </div>
      </footer>
    </div>
  );
}
