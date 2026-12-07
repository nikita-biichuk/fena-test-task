import type { AdminTicketFilter, TicketStatus } from '../model/types';

export const TICKET_STATUS_LABELS: Record<TicketStatus, string> = {
  open: 'Open',
  closed: 'Closed',
};

export const TICKET_FILTER_LABELS: Record<AdminTicketFilter, string> = {
  open: 'Open',
  closed: 'Closed',
  all: 'All',
};
