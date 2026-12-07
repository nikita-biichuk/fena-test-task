/** Customers module. */
export { CustomersModule } from './customers.module';
/** Finds, upserts and locks customers. */
export { CustomersService } from './customers.service';
/** Edits, suspends, unsuspends and anonymises a customer, under the customer lock. */
export { CustomerLifecycleService } from './customer-lifecycle.service';
/** A customer with the times the admin page shows. */
export type { CustomerRecord } from './customer-records';
/** The name an email greets a customer with, with a fallback when the customer row is gone. */
export { greetingNameOf } from './greeting-name';
/** Upserts the seed customers. */
export { seedCustomers } from './customers.seed';
/** Emails of the seed customers, for seeds of other modules. */
export { SEED_CUSTOMER_EMAILS } from './customers.seed';
/** Maps customer emails to IDs for scripts such as the coupon seed. */
export { findCustomerIdsByEmail } from './customer-ids';
/** 403 `ACCOUNT_SUSPENDED`: a suspended account cannot quote, order or pay. */
export { AccountSuspendedError } from './customers.errors';
/** Throws `AccountSuspendedError` for a suspended customer (and 401 for a deleted one). */
export { assertCanOrder } from './customers.errors';
/** Whether an account may quote, order and pay: null, or why not (`suspended`, `deleted`). */
export { orderingRefusal } from './domain/ordering';
