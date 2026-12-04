// Public surface of the orders module.
/** Orders module: quotes, order creation, reading orders, the timeline and reorder. */
export { OrdersModule } from './orders.module';
/** The payment status changes of an order, without any HTTP or Redis: loaded by the api and the worker. */
export { OrderLifecycleModule } from './order-lifecycle.module';
/** The delayed expiry job handler, exported so a test can run it on a fake job. */
export { OrderExpiryProcessor } from './jobs/order-expiry.processor';
/** Worker only submodule: the delayed order expiry job and the sweeper. */
export { OrdersJobsModule } from './jobs/orders-jobs.module';
/** Quotes and places orders, and reads them back. */
export { OrdersService } from './orders.service';
/** Locks an order for payment, marks it paid, expires it. */
export { OrderLifecycleService } from './order-lifecycle.service';
/** An order locked for payment: what the payment needs, nothing more. */
export type { PayableOrder } from './order-lifecycle.service';
/** An order locked for a refund: what the refund rules need, nothing more. */
export type { RefundableOrder } from './order-lifecycle.service';
/** The order a payer or refund requester may act on: who owns it, nothing else. */
export type { PayTarget } from './order-lifecycle.service';
/** What a viewer of an order brings: a session, a private token, or both. */
export type { OrderViewer } from './order-access';
/** 409 `ORDER_EXPIRED`: the order expired, so it can no longer be paid. */
export { OrderExpiredError } from './orders.errors';
