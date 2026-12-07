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
  SettingsIcon,
  TicketPercentIcon,
  UndoIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react';
import { NavLink } from 'react-router';
import { queuesBoardUrl, routePaths } from '@/shared/config';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/button';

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

const ACTIVE_CLASS =
  'justify-start aria-[current=page]:border-l-primary-indicator aria-[current=page]:bg-secondary aria-[current=page]:font-semibold aria-[current=page]:text-secondary-foreground';

interface AdminNavProps {
  className?: string;
  /** Called when a link is followed, so the phone sheet can close. */
  onNavigate?: () => void;
}

/** The admin page links in groups, shared by the wide screen sidebar and the phone sheet. */
export function AdminNav({ className, onNavigate }: AdminNavProps) {
  return (
    <nav aria-label="Admin" className={cn('flex flex-col gap-4 px-3 pb-3', className)}>
      {adminGroups.map((group) => (
        <div key={group.heading} className="flex flex-col gap-1">
          <p className="px-2.5 text-xs font-medium text-muted-foreground">{group.heading}</p>
          {group.links.map((link) => (
            <Button key={link.to} asChild variant="ghost" size="sm" className={ACTIVE_CLASS}>
              <NavLink to={link.to} end={link.end ?? false} onClick={onNavigate}>
                <link.icon aria-hidden="true" />
                {link.label}
              </NavLink>
            </Button>
          ))}
        </div>
      ))}
      <div className="flex flex-col gap-1">
        <p className="px-2.5 text-xs font-medium text-muted-foreground">Tools</p>
        {/* Bull Board is a page of the API behind the admin session, so it is a plain link, in a new tab. */}
        <Button asChild variant="ghost" size="sm" className="justify-start">
          <a href={queuesBoardUrl} target="_blank" rel="noopener noreferrer" onClick={onNavigate}>
            <ActivityIcon aria-hidden="true" />
            Queues (Bull Board)
            <ExternalLinkIcon className="size-3 text-muted-foreground" aria-hidden="true" />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        </Button>
      </div>
      <Button asChild variant="outline" size="sm" className="mt-2 justify-start">
        <NavLink to={routePaths.storefront} onClick={onNavigate}>
          Back to shop
        </NavLink>
      </Button>
    </nav>
  );
}
