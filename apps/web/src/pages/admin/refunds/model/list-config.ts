/** List params of the refunds page; `customerId` and `orderId` come from links. */
export const REFUND_LIST = {
  sorts: ['createdAt'],
  defaultSort: 'createdAt',
  defaultDir: 'desc',
  filters: ['status', 'customerId', 'orderId'],
} as const;
