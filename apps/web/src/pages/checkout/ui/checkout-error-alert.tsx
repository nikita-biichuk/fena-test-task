import { TriangleAlertIcon } from 'lucide-react';
import { NavLink } from 'react-router';
import { routePaths } from '@/shared/config';
import { Alert, AlertDescription } from '@/shared/ui/alert';

/** A checkout failure the customer cannot fix on this page, with a way back to the cart. */
export function CheckoutErrorAlert({ message }: { message: string }) {
  return (
    <Alert variant="destructive">
      <TriangleAlertIcon aria-hidden="true" />
      <AlertDescription className="flex flex-col gap-2">
        {message}
        <NavLink to={routePaths.cart} className="w-fit underline underline-offset-4">
          Back to your cart
        </NavLink>
      </AlertDescription>
    </Alert>
  );
}
