import { PackageIcon } from 'lucide-react';
import { NavLink, Outlet } from 'react-router';
import { NeedHelp } from '@/entities/support';
import { routePaths } from '@/shared/config';
import { BrandMark } from '@/shared/ui/brand-mark';
import { Button } from '@/shared/ui/button';
import { ThemeToggle } from '@/shared/ui/theme-toggle';
import { AccountLinks } from './account-links';
import { AccountMenu } from './account-menu';
import { CartLink } from './cart-link';
import { CurrencySwitch } from './currency-switch';
import { ContactSupport } from './contact-support';
import { HEADER_LINK_CLASS } from './header-link';
import { RegionPicker } from './region-picker';

export function StorefrontLayout() {
  return (
    <div data-layout="storefront" className="flex min-h-svh flex-col">
      <header className="border-b border-border bg-background">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between gap-2 px-4">
          <NavLink
            to={routePaths.storefront}
            className="flex items-center gap-2.5 rounded-lg font-heading text-sm font-semibold tracking-tight outline-none focus-visible:ring-3 focus-visible:ring-ring sm:text-xl"
          >
            <BrandMark icon={PackageIcon} tone="primary" size="responsive" />
          </NavLink>
          <div className="flex items-center gap-1 sm:gap-2">
            <nav aria-label="Main" className="flex items-center gap-1">
              <Button asChild variant="ghost" size="sm" className={HEADER_LINK_CLASS}>
                <NavLink to={routePaths.storefront} end>
                  Products
                </NavLink>
              </Button>
              <AccountLinks />
              <CartLink />
            </nav>
            <RegionPicker />
            <CurrencySwitch />
            <ThemeToggle />
            <AccountMenu />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:py-12">
        <Outlet />
      </main>
      <footer className="border-t bg-card">
        {/* The extra bottom space keeps the footer text above the floating Contact support button when scrolled to the end. */}
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2 px-4 pt-6 pb-20 text-sm text-muted-foreground">
          <p>Fena Test Task. Prices include VAT.</p>
          <NeedHelp />
        </div>
      </footer>
      <ContactSupport />
    </div>
  );
}
