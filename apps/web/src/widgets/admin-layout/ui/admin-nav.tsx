import {
  ActivityIcon,
  ArrowLeftRightIcon,
  ClipboardListIcon,
  ExternalLinkIcon,
  FileTextIcon,
  GaugeIcon,
  InboxIcon,
  MailWarningIcon,
  PackageIcon,
  ReceiptTextIcon,
  SettingsIcon,
  TicketPercentIcon,
  UndoIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { NavLink } from 'react-router';
import { ticketQueries } from '@/entities/ticket';
import { queuesBoardUrl, routePaths } from '@/shared/config';
import { pluralize } from '@/shared/lib/format';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/button';

interface AdminLink {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  /** The count shown beside the label. */
  badge?: 'openTickets';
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
      { to: routePaths.adminTickets, label: 'Tickets', icon: InboxIcon, badge: 'openTickets' },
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

/** The number of open tickets; the words after it say what it counts, for a screen reader. */
function OpenCount({ count }: { count: number }) {
  return (
    <>
      <span
        aria-hidden="true"
        className="ml-auto min-w-5 rounded-full bg-background px-1.5 text-center text-xs font-medium text-foreground tabular-nums ring-1 ring-border"
      >
        {count}
      </span>
      <span className="sr-only">, {pluralize(count, 'open ticket')}</span>
    </>
  );
}

interface AdminNavProps {
  className?: string;
  /** Called when a link is followed, so the phone sheet can close. */
  onNavigate?: () => void;
}

/** The admin page links in groups, shared by the wide screen sidebar and the phone sheet. */
export function AdminNav({ className, onNavigate }: AdminNavProps) {
  const counts = useQuery(ticketQueries.counts());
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
                {link.badge && counts.data ? <OpenCount count={counts.data.open} /> : null}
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
