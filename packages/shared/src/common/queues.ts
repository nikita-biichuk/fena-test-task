/** Names of every queue. Later specs add theirs here. */
export const QUEUE_NAMES = {
  email: 'email',
  emailDlq: 'email-dlq',
  outboxRelay: 'outbox-relay',
  orderExpiry: 'order-expiry',
  expirySweeper: 'expiry-sweeper',
  refunds: 'refunds',
  refundSweeper: 'refund-sweeper',
  maintenanceSweeper: 'maintenance-sweeper',
} as const;

/** Queues a worker can consume. The dead letter queue is read in the admin, never consumed. */
export const CONSUMER_QUEUES = [
  QUEUE_NAMES.email,
  QUEUE_NAMES.outboxRelay,
  QUEUE_NAMES.orderExpiry,
  QUEUE_NAMES.expirySweeper,
  QUEUE_NAMES.refunds,
  QUEUE_NAMES.refundSweeper,
  QUEUE_NAMES.maintenanceSweeper,
] as const;

/** Name of a queue a worker can consume. */
export type ConsumerQueue = (typeof CONSUMER_QUEUES)[number];
