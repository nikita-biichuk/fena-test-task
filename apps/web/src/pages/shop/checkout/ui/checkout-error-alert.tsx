import { NavLink } from 'react-router';
import { SupportLink } from '@/entities/support';
import { routePaths } from '@/shared/config';
import { ErrorAlert } from '@/shared/ui/error-alert';

export function CheckoutErrorAlert({
  message,
  needsSupport,
}: {
  message: string;
  needsSupport: boolean;
}) {
  return (
    <ErrorAlert descriptionClassName="flex flex-col gap-2">
      <span>
        {message} {needsSupport ? <SupportLink /> : null}
      </span>
      <NavLink to={routePaths.cart} className="w-fit underline underline-offset-4">
        Back to your cart
      </NavLink>
    </ErrorAlert>
  );
}
