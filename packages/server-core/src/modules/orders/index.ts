/** Orders module: quotes, order creation, reading orders, the timeline and reorder. */
export { OrdersModule } from './orders.module';
/** The payment status changes of an order, with no HTTP or Redis. */
export { OrderLifecycleModule } from './lifecycle/order-lifecycle.module';
/** The delayed expiry job handler, exported so a test can run it on a fake job. */
export { OrderExpiryProcessor } from './jobs/order-expiry.processor';
/** Worker only submodule: the delayed order expiry job and the sweeper. */
export { OrdersJobsModule } from './jobs/orders-jobs.module';
/** Locks an order for payment, marks it paid, expires it. */
export { OrderLifecycleService } from './lifecycle/order-lifecycle.service';
/** An order locked for payment: what the payment needs, nothing more. */
export type { PayableOrder } from './lifecycle/order-lifecycle.service';
/** What a viewer of an order brings: a session, a private token, or both. */
export type { OrderViewer } from './access/order-access';
/** 409 `ORDER_EXPIRED`: the order expired, so it can no longer be paid. */
export { OrderExpiredError } from './orders.errors';
/** What an admin reads from orders: list, one order, dashboard numbers and a few facts. */
export { OrdersAdminService } from './listing/orders-admin.service';
/** The orders of one customer as a whole: lock them, find the pending one, anonymise their email, the Overview numbers. */
export { CustomerOrdersService } from './account/customer-orders.service';
/** What the Overview reads from orders. */
export type { CustomerOrdersOverview } from './account/customer-orders.service';
