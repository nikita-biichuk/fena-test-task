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
/** What a viewer of an order brings: a session, a private token, or both. */
export type { OrderViewer } from './order-access';
/** 409 `ORDER_EXPIRED`: the order expired, so it can no longer be paid. */
export { OrderExpiredError } from './orders.errors';
/** What an admin reads from orders: the list, one order, the dashboard numbers and a few facts for other screens. */
export { OrdersAdminService } from './orders-admin.service';
/** One row of the admin orders list. */
export type { AdminOrderSummary } from './orders-admin.service';
/** An order as an admin sees it. */
export type { AdminOrderView } from './orders-admin.service';
/** The order numbers behind the dashboard, for one window. */
export type { OrderDashboardRows } from './orders.repository';
/** How many days back a dashboard range reaches, or null for all time. */
export { rangeDays } from './orders-admin.service';
