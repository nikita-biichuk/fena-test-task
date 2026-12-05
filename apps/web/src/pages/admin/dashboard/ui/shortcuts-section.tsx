import { Link } from 'react-router';
import { ActivityIcon, UndoIcon } from 'lucide-react';
import { queuesBoardUrl, routePaths } from '@/shared/config';
import { Button } from '@/shared/ui/button';
import { AttentionCard } from './stat-cards';

/** Links to the refunds queue and to Bull Board. */
export function ShortcutsSection() {
  return (
    <section aria-label="Shortcuts" className="grid gap-4 md:grid-cols-2">
      <AttentionCard
        icon={UndoIcon}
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
        icon={ActivityIcon}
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
