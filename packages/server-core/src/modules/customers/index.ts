// Public surface of the customers module.
/** Customers module. */
export { CustomersModule } from './customers.module';
/** Finds and upserts customers. */
export { CustomersService } from './customers.service';
/** A customer with the times the admin page shows. */
export type { CustomerRecord } from './customers.service';
/** Input to upsert a customer. */
export type { CustomerInput } from './customers.service';
/** Upserts the seed customers. */
export { seedCustomers } from './customers.seed';
/** Emails of the seed customers, for seeds of other modules. */
export { SEED_CUSTOMER_EMAILS } from './customers.seed';
/** Maps customer emails to IDs for scripts such as the coupon seed. */
export { findCustomerIdsByEmail } from './customer-ids';
