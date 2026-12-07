import { CircleCheckIcon, InboxIcon } from 'lucide-react';
import { Badge } from '@/shared/ui/badge';
import { TICKET_STATUS_LABELS } from '../config/labels';
import type { TicketStatus } from '../model/types';

/** In words and an icon, never colour alone. */
export function TicketStatusBadge({ status }: { status: TicketStatus }) {
  const Icon = status === 'open' ? InboxIcon : CircleCheckIcon;
  return (
    <Badge variant={status === 'open' ? 'warning' : 'success'}>
      <Icon aria-hidden="true" />
      {TICKET_STATUS_LABELS[status]}
    </Badge>
  );
}
