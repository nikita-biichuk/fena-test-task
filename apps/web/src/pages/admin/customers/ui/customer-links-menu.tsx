import type { AdminCustomer } from '@fena-test-task/shared';
import { adminLinks } from '@/shared/config';
import { MoreLinksMenu } from '@/shared/ui/more-links-menu';

/** Where to see everything about one customer: their orders, payments, refunds and history. */
export function CustomerLinksMenu({ customer }: { customer: AdminCustomer }) {
  const { id } = customer;
  return (
    <MoreLinksMenu
      label={`More actions for ${customer.name}`}
      items={[
        { label: 'View orders', to: adminLinks.orders({ customerId: id }) },
        { label: 'View payments', to: adminLinks.transactions({ customerId: id }) },
        { label: 'View refunds', to: adminLinks.refunds({ customerId: id }) },
        { label: 'View history', to: adminLinks.audit({ targetType: 'customer', targetId: id }) },
      ]}
    />
  );
}
