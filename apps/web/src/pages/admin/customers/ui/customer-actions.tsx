import { type AdminCustomer } from '@fena-test-task/shared';
import { DeleteCustomerDialog } from './delete-customer-dialog';
import { EditCustomerDialog } from './edit-customer-dialog';
import { SuspendCustomerDialog } from './suspend-customer-dialog';
import { UnsuspendCustomerDialog } from './unsuspend-customer-dialog';

/** What an admin can do to an account; a deleted one is read only. */
export function CustomerActions({ customer }: { customer: AdminCustomer }) {
  if (customer.status === 'deleted') {
    return <span className="text-sm text-muted-foreground">Read only</span>;
  }
  return (
    <div className="flex flex-wrap gap-2">
      <EditCustomerDialog customer={customer} />
      {customer.status === 'suspended' ? (
        <UnsuspendCustomerDialog customer={customer} />
      ) : (
        <SuspendCustomerDialog customer={customer} />
      )}
      <DeleteCustomerDialog customer={customer} />
    </div>
  );
}
