import { NavLink } from 'react-router';
import { routePaths } from '@/shared/config';
import { ErrorAlert } from '@/shared/ui/error-alert';

export function CheckoutErrorAlert({ message }: { message: string }) {
  return (
    <ErrorAlert descriptionClassName="flex flex-col gap-2">
      {message}
      <NavLink to={routePaths.cart} className="w-fit underline underline-offset-4">
        Back to your cart
      </NavLink>
    </ErrorAlert>
  );
}
