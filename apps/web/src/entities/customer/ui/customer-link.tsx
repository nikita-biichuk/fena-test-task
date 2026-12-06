import type { ReactNode } from 'react';
import { adminLinks } from '@/shared/config';
import { TextLink } from '@/shared/ui/text-link';

interface CustomerLinkProps {
  customerId: string;
  /** What the link shows: a name or an email. It also names the link for assistive tech. */
  text: string;
  className?: string;
  children?: ReactNode;
}

/** Opens the customers list on this one customer, whose row has the customer's actions. */
export function CustomerLink({ customerId, text, className, children }: CustomerLinkProps) {
  return (
    <TextLink
      to={adminLinks.customer(customerId)}
      label={`Open customer ${text}`}
      className={className}
    >
      {children ?? text}
    </TextLink>
  );
}
