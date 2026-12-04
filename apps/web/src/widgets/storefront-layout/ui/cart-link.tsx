import { ShoppingCartIcon } from 'lucide-react';
import { NavLink } from 'react-router';
import { useCart } from '@/entities/cart';
import { routePaths } from '@/shared/config';
import { Button } from '@/shared/ui/button';

/** The cart link of the header, with the number of items in the cart. */
export function CartLink() {
  const { count } = useCart();
  return (
    <Button asChild variant="ghost" size="lg" className="relative h-9 min-w-11 px-2.5">
      <NavLink
        to={routePaths.cart}
        aria-label={
          count === 0 ? 'Cart, empty' : `Cart, ${count} ${count === 1 ? 'item' : 'items'}`
        }
      >
        <ShoppingCartIcon className="size-5" aria-hidden="true" />
        {count > 0 ? (
          <span
            data-testid="cart-count"
            aria-hidden="true"
            className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-xs font-medium text-primary-foreground tabular-nums"
          >
            {count}
          </span>
        ) : null}
      </NavLink>
    </Button>
  );
}
