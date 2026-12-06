import { NavLink } from 'react-router';
import { SuspendedSupportLink } from '@/entities/support';
import { routePaths } from '@/shared/config';
import { ErrorAlert } from '@/shared/ui/error-alert';
import { checkoutErrorMessage } from '../model/messages';

export function CheckoutErrorAlert({ error }: { error: Error }) {
  return (
    <ErrorAlert descriptionClassName="flex flex-col gap-2">
      <span>
        {checkoutErrorMessage(error)} <SuspendedSupportLink error={error} />
      </span>
      <NavLink to={routePaths.cart} className="w-fit underline underline-offset-4">
        Back to your cart
      </NavLink>
    </ErrorAlert>
  );
}
