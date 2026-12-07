/** Tickets are always newest first; the status button is the only filter. */
export const TICKET_LIST = {
  sorts: ['createdAt'],
  defaultSort: 'createdAt',
  defaultDir: 'desc',
  filters: ['status'],
} as const;
