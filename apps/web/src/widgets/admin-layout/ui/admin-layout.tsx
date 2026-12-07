import {
  ActivityIcon,
  ArrowLeftRightIcon,
  ClipboardListIcon,
  ExternalLinkIcon,
  FileTextIcon,
  GaugeIcon,
  MailWarningIcon,
  PackageIcon,
  ReceiptTextIcon,
  ShieldCheckIcon,
  SettingsIcon,
  TicketPercentIcon,
  UndoIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react';
import { NavLink, Outlet } from 'react-router';
import { Badge } from '@/shared/ui/badge';
import { BrandMark } from '@/shared/ui/brand-mark';
import { queuesBoardUrl, routePaths } from '@/shared/config';
import { Button } from '@/shared/ui/button';
import { ThemeToggle } from '@/shared/ui/theme-toggle';
import { AdminAccount } from './admin-account';

interface AdminLink {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

const adminGroups: { heading: string; links: AdminLink[] }[] = [
  {
    heading: 'Overview',
    links: [{ to: routePaths.admin, label: 'Dashboard', icon: GaugeIcon, end: true }],
  },
  {
    heading: 'Sales',
    links: [
      { to: routePaths.adminOrders, label: 'Orders', icon: ReceiptTextIcon },
      { to: routePaths.adminTransactions, label: 'Transactions', icon: ArrowLeftRightIcon },
      { to: routePaths.adminRefunds, label: 'Refunds', icon: UndoIcon },
    ],
  },
  {
    heading: 'Catalog',
    links: [
      { to: routePaths.adminCustomers, label: 'Customers', icon: UsersIcon },
      { to: routePaths.adminProducts, label: 'Products', icon: PackageIcon },
      { to: routePaths.adminCoupons, label: 'Coupons', icon: TicketPercentIcon },
    ],
  },
  {
    heading: 'Operations',
    links: [
      { to: routePaths.adminEmails, label: 'Failed emails', icon: MailWarningIcon },
      { to: routePaths.adminAudit, label: 'Audit log', icon: ClipboardListIcon },
    ],
  },
  {
    heading: 'Configuration',
    links: [
      { to: routePaths.adminSettings, label: 'Settings', icon: SettingsIcon },
      { to: routePaths.adminTemplates, label: 'Email templates', icon: FileTextIcon },
    ],
  },
];

export function AdminLayout() {
  return (
    <div data-layout="admin" className="flex min-h-svh flex-col bg-background md:flex-row">
      {/* On a wide screen the sidebar stays put while the page scrolls, and scrolls on its own only
          when the window is too short for its links. */}
      <aside className="flex flex-col border-b bg-sidebar text-sidebar-foreground md:sticky md:top-0 md:h-svh md:w-60 md:shrink-0 md:border-r md:border-b-0">
        <div className="flex items-center justify-between gap-2 px-4 py-4 md:flex-col md:items-start md:gap-3">
          <span className="flex items-center gap-2 font-heading text-lg font-semibold tracking-tight">
            <BrandMark icon={ShieldCheckIcon} tone="primary" size="small" />
          </span>
          <div className="flex items-center gap-2">
            <Badge variant="secondary">Admin console</Badge>
            <ThemeToggle />
          </div>
        </div>
        <nav
          aria-label="Admin"
          className="relative flex gap-1 overflow-x-auto px-3 pb-3 md:min-h-0 md:flex-1 md:flex-col md:gap-4 md:overflow-x-hidden md:overflow-y-auto md:pb-3"
        >
          {adminGroups.map((group) => (
            <div key={group.heading} className="flex gap-1 md:flex-col">
              <p className="hidden px-2.5 text-xs font-medium text-muted-foreground md:block">
                {group.heading}
              </p>
              {group.links.map((link) => (
                <Button
                  key={link.to}
                  asChild
                  variant="ghost"
                  size="sm"
                  className="justify-start aria-[current=page]:border-l-primary-indicator aria-[current=page]:bg-secondary aria-[current=page]:font-semibold aria-[current=page]:text-secondary-foreground"
                >
                  <NavLink to={link.to} end={link.end ?? false}>
                    <link.icon aria-hidden="true" />
                    {link.label}
                  </NavLink>
                </Button>
              ))}
            </div>
          ))}
          <div className="flex gap-1 md:flex-col">
            <p className="hidden px-2.5 text-xs font-medium text-muted-foreground md:block">
              Tools
            </p>
            {/* Bull Board is a page of the API behind the admin session, so it is a plain link, in a new tab. */}
            <Button asChild variant="ghost" size="sm" className="justify-start">
              <a href={queuesBoardUrl} target="_blank" rel="noopener noreferrer">
                <ActivityIcon aria-hidden="true" />
                Queues (Bull Board)
                <ExternalLinkIcon className="size-3 text-muted-foreground" aria-hidden="true" />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </Button>
          </div>
          <Button asChild variant="outline" size="sm" className="justify-start md:mt-2">
            <NavLink to={routePaths.storefront}>Back to shop</NavLink>
          </Button>
        </nav>
        <AdminAccount />
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8">
        <Outlet />
      </main>
    </div>
  );
}
