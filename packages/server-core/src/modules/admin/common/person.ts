import type { AdminPerson } from '@fena-test-task/shared';

export type Person = AdminPerson;

export function toPerson(customer: Person): Person {
  return { id: customer.id, name: customer.name, email: customer.email };
}
