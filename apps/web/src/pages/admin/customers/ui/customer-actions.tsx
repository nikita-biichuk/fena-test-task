import { type AdminCustomer } from '@fena-test-task/shared';
import { CustomerLinksMenu } from './customer-links-menu';
import { DeleteCustomerDialog } from './delete-customer-dialog';
import { EditCustomerDialog } from './edit-customer-dialog';
import { SuspendCustomerDialog } from './suspend-customer-dialog';
import { UnsuspendCustomerDialog } from './unsuspend-customer-dialog';

/** What an admin can do to an account; a deleted one is read only, but its records can still be opened. */
export function CustomerActions({ customer }: { customer: AdminCustomer }) {
  if (customer.status === 'deleted') {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">Read only</span>
        <CustomerLinksMenu customer={customer} />
      </div>
    );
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
      <CustomerLinksMenu customer={customer} />
    </div>
  );
}
