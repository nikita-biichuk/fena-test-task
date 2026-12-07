import {
  CreditCardIcon,
  LayoutDashboardIcon,
  PackageIcon,
  SettingsIcon,
  Undo2Icon,
  type LucideIcon,
} from 'lucide-react';
import { NavLink, Outlet } from 'react-router';
import { routePaths } from '@/shared/config';
import { Button } from '@/shared/ui/button';
import { ScrollFade } from '@/shared/ui/scroll-fade';

interface AccountLink {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

const ACCOUNT_LINKS: AccountLink[] = [
  { to: routePaths.account, label: 'Overview', icon: LayoutDashboardIcon, end: true },
  { to: routePaths.accountOrders, label: 'Orders', icon: PackageIcon },
  { to: routePaths.accountPayments, label: 'Payments', icon: CreditCardIcon },
  { to: routePaths.accountRefunds, label: 'Refunds', icon: Undo2Icon },
  { to: routePaths.accountSettings, label: 'Settings', icon: SettingsIcon },
];

// The navy mark sits under the item on a phone (a tab bar) and beside it on a wide screen (a side nav).
const ITEM_CLASS =
  'shrink-0 w-auto justify-start rounded-lg text-sidebar-foreground aria-[current=page]:border-b-2 aria-[current=page]:border-b-primary-indicator aria-[current=page]:bg-sidebar-accent aria-[current=page]:font-semibold aria-[current=page]:text-sidebar-accent-foreground lg:h-9 lg:w-full lg:aria-[current=page]:border-b lg:aria-[current=page]:border-b-transparent lg:aria-[current=page]:border-l-2 lg:aria-[current=page]:border-l-primary-indicator';

/** The customer's account area: a side nav on a wide screen, a scrollable tab bar on a phone. */
export function AccountLayout() {
  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-10">
      <nav
        aria-label="Account"
        className="relative -mx-4 border-b border-sidebar-border bg-sidebar lg:sticky lg:top-6 lg:mx-0 lg:w-56 lg:shrink-0 lg:rounded-xl lg:border"
      >
        <ScrollFade className="px-4 py-2 lg:overflow-visible lg:p-2">
          <div className="flex gap-1 lg:flex-col">
            {ACCOUNT_LINKS.map((link) => (
              <Button key={link.to} asChild variant="ghost" size="sm" className={ITEM_CLASS}>
                <NavLink to={link.to} end={link.end ?? false}>
                  <link.icon aria-hidden="true" />
                  {link.label}
                </NavLink>
              </Button>
            ))}
          </div>
        </ScrollFade>
      </nav>
      <div className="min-w-0 flex-1">
        <Outlet />
      </div>
    </div>
  );
}
