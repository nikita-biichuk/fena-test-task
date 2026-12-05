import { NavLink, Outlet } from 'react-router';
import { routePaths } from '@/shared/config';
import { Button } from '@/shared/ui/button';
import { ThemeToggle } from '@/shared/ui/theme-toggle';
import { AccountMenu } from './account-menu';
import { CartLink } from './cart-link';
import { RegionPicker } from './region-picker';

export function StorefrontLayout() {
  return (
    <div data-layout="storefront" className="flex min-h-svh flex-col">
      <header className="border-b bg-background">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between gap-2 px-4">
          <NavLink
            to={routePaths.storefront}
            className="text-sm font-semibold tracking-tight sm:text-xl"
          >
            Fena Test Task
          </NavLink>
          <div className="flex items-center gap-1 sm:gap-2">
            <nav aria-label="Main" className="flex items-center gap-1">
              <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
                <NavLink to={routePaths.storefront} end>
                  Products
                </NavLink>
              </Button>
              <CartLink />
            </nav>
            <RegionPicker />
            <ThemeToggle />
            <AccountMenu />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:py-12">
        <Outlet />
      </main>
      <footer className="border-t">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-6 text-sm text-muted-foreground">
          <p>Fena Test Task. Prices include VAT.</p>
        </div>
      </footer>
    </div>
  );
}
