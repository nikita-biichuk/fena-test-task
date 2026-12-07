import { useState } from 'react';
import {
  CreditCardIcon,
  LayoutDashboardIcon,
  MenuIcon,
  PackageIcon,
  SettingsIcon,
  Undo2Icon,
  type LucideIcon,
} from 'lucide-react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { routePaths } from '@/shared/config';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/shared/ui/sheet';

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

const ITEM_CLASS =
  'h-9 w-full justify-start rounded-lg text-sidebar-foreground aria-[current=page]:border-l-2 aria-[current=page]:border-l-primary-indicator aria-[current=page]:bg-sidebar-accent aria-[current=page]:font-semibold aria-[current=page]:text-sidebar-accent-foreground';

function currentLink(pathname: string) {
  return ACCOUNT_LINKS.find((link) =>
    link.end ? pathname === link.to : pathname === link.to || pathname.startsWith(`${link.to}/`),
  );
}

function AccountLinks({ className, onNavigate }: { className?: string; onNavigate?: () => void }) {
  return (
    <nav aria-label="Account" className={cn('flex flex-col gap-1', className)}>
      {ACCOUNT_LINKS.map((link) => (
        <Button key={link.to} asChild variant="ghost" size="sm" className={ITEM_CLASS}>
          <NavLink to={link.to} end={link.end ?? false} onClick={onNavigate}>
            <link.icon aria-hidden="true" />
            {link.label}
          </NavLink>
        </Button>
      ))}
    </nav>
  );
}

/** Below `lg`: a button naming the current page that opens the account links in a sheet. */
function AccountMenuSheet() {
  const [open, setOpen] = useState(false);
  const current = currentLink(useLocation().pathname) ?? ACCOUNT_LINKS[0];
  const CurrentIcon = current?.icon ?? MenuIcon;

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          variant="outline"
          className="w-full justify-start lg:hidden"
          aria-label={`Account pages, ${current?.label ?? 'Overview'}`}
        >
          <MenuIcon aria-hidden="true" />
          <CurrentIcon aria-hidden="true" className="ml-1 text-muted-foreground" />
          {current?.label}
        </Button>
      </SheetTrigger>
      <SheetContent
        side="left"
        aria-describedby={undefined}
        className="gap-0 bg-sidebar text-sidebar-foreground"
      >
        <SheetHeader>
          <SheetTitle>Account</SheetTitle>
        </SheetHeader>
        <AccountLinks className="px-3 pb-3" onNavigate={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}

/** The customer's account area: a side nav on a wide screen, a menu sheet on a phone. */
export function AccountLayout() {
  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-10">
      <AccountMenuSheet />
      <div className="hidden rounded-xl border border-sidebar-border bg-sidebar p-2 lg:sticky lg:top-6 lg:block lg:w-56 lg:shrink-0">
        <AccountLinks />
      </div>
      <div className="min-w-0 flex-1">
        <Outlet />
      </div>
    </div>
  );
}
