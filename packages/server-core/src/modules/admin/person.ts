/** Who an admin screen shows for a customer. */
export interface Person {
  id: string;
  name: string;
  email: string;
}

/** Cuts a customer down to what an admin screen shows. */
export function toPerson(customer: Person): Person {
  return { id: customer.id, name: customer.name, email: customer.email };
}
