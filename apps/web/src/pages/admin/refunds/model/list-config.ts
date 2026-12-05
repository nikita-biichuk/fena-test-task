/**
 * The server takes no sort (open refunds come oldest first), so the one sort here is never changed
 * or sent.
 */
export const REFUND_LIST = {
  sorts: ['createdAt'],
  defaultSort: 'createdAt',
  defaultDir: 'desc',
  filters: ['status'],
} as const;
