import { adminLinks } from '@/shared/config';
import { TextLink } from '@/shared/ui/text-link';
import type { AdminTicketSummary } from '../model/types';

/** The customer's name as a link when the sender was logged in, else "Guest": the email never decides who they are. */
export function TicketSender({ customer }: Pick<AdminTicketSummary, 'customer'>) {
  if (!customer) return <span>Guest</span>;
  return (
    <TextLink to={adminLinks.customer(customer.id)} label={`Open customer ${customer.name}`}>
      {customer.name}
    </TextLink>
  );
}
