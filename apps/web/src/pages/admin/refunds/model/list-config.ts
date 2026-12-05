/** List params of the refunds page. */
export const REFUND_LIST = {
  sorts: ['createdAt'],
  defaultSort: 'createdAt',
  defaultDir: 'desc',
  filters: ['status'],
} as const;
