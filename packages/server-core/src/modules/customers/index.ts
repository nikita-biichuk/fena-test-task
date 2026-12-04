// Public surface of the customers module.
/** Customers module. */
export { CustomersModule } from './customers.module';
/** Finds and upserts customers. */
export { CustomersService } from './customers.service';
/** Input to upsert a customer. */
export type { CustomerInput } from './customers.service';
/** Upserts the seed customers. */
export { seedCustomers } from './customers.seed';
