import { NavLink } from 'react-router';
import { routePaths } from '@/shared/config';
import { Button } from '@/shared/ui/button';

/** What the checkout shows when the cart has nothing in it. */
export function EmptyCheckout() {
  return (
    <div className="flex flex-col items-start gap-4 py-8">
      <title>Checkout · Fena Test Task</title>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Checkout</h1>
      <p className="text-muted-foreground">Your cart is empty, so there is nothing to check out.</p>
      <Button asChild>
        <NavLink to={routePaths.storefront}>Browse products</NavLink>
      </Button>
    </div>
  );
}
