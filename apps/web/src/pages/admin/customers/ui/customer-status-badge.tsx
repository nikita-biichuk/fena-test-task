import { type AdminCustomer } from '@fena-test-task/shared';
import { Badge } from '@/shared/ui/badge';
import { CUSTOMER_STATUS_LABELS } from '../config/status-labels';

const VARIANTS = {
  active: 'success',
  suspended: 'warning',
  deleted: 'secondary',
} as const;

/** The account status, with the suspension reason under it while suspended. */
export function CustomerStatusBadge({ customer }: { customer: AdminCustomer }) {
  return (
    <div className="flex flex-col items-start gap-1">
      <Badge variant={VARIANTS[customer.status]}>{CUSTOMER_STATUS_LABELS[customer.status]}</Badge>
      {customer.status === 'suspended' && customer.suspensionReason ? (
        <span className="line-clamp-2 max-w-48 text-xs text-muted-foreground">
          {customer.suspensionReason}
        </span>
      ) : null}
    </div>
  );
}
