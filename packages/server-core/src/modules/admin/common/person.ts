import type { AdminPerson } from '@fena-test-task/shared';

/** Who an admin screen shows for a customer, from the shared contract. */
export type Person = AdminPerson;

/** Cuts a customer down to what an admin screen shows. */
export function toPerson(customer: Person): Person {
  return { id: customer.id, name: customer.name, email: customer.email };
}
