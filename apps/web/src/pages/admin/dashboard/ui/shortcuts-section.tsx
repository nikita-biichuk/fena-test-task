import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { ActivityIcon, InboxIcon, UndoIcon } from 'lucide-react';
import { ticketQueries } from '@/entities/ticket';
import { queuesBoardUrl, routePaths } from '@/shared/config';
import { pluralize } from '@/shared/lib/format';
import { Button } from '@/shared/ui/button';
import { AttentionCard } from './stat-cards';

export function ShortcutsSection() {
  const tickets = useQuery(ticketQueries.counts());
  const open = tickets.data?.open;
  return (
    <section aria-label="Shortcuts" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      <AttentionCard
        icon={UndoIcon}
        tone="warning"
        title="Refund requests"
        value="Queue"
        hint="Approve or reject requests, then simulate the provider's answer."
        action={
          <Button asChild variant="outline" size="sm">
            <Link to={routePaths.adminRefunds}>Open the refunds queue</Link>
          </Button>
        }
      />
      <AttentionCard
        icon={InboxIcon}
        tone="info"
        title="Support tickets"
        value={open === undefined ? '...' : `${open} open`}
        hint={
          open === undefined
            ? 'Messages from the Contact support button.'
            : `${pluralize(open, 'message')} from the Contact support button ${open === 1 ? 'is' : 'are'} waiting for an answer.`
        }
        action={
          <Button asChild variant="outline" size="sm">
            <Link to={routePaths.adminTickets}>Open the tickets list</Link>
          </Button>
        }
      />
      <AttentionCard
        icon={ActivityIcon}
        tone="info"
        title="Queues"
        value="Bull Board"
        hint="See the email, expiry and refund queues, and their failed jobs."
        action={
          <Button asChild variant="outline" size="sm">
            <a href={queuesBoardUrl} target="_blank" rel="noopener noreferrer">
              Open Bull Board
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          </Button>
        }
      />
    </section>
  );
}
