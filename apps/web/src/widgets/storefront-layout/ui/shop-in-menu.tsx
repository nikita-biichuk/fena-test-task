import type { ReactNode, Ref } from 'react';
import { GlobeIcon } from 'lucide-react';
import { useShopper } from '@/entities/session';
import { CURRENCY_SYMBOLS } from '@/shared/config';
import { Button } from '@/shared/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu';

/** The header's "Shop in" menu, the same for a guest and a customer; the caller fills the choices. */
export function ShopInMenu({
  label,
  triggerRef,
  children,
}: {
  label: string;
  triggerRef?: Ref<HTMLButtonElement>;
  children: ReactNode;
}) {
  const shopper = useShopper();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          ref={triggerRef}
          variant="outline"
          className="min-w-11 gap-1.5 px-2.5"
          aria-label={label}
        >
          <GlobeIcon aria-hidden="true" />
          <span aria-hidden="true">
            {shopper.country} {CURRENCY_SYMBOLS[shopper.currency]}
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        <DropdownMenuLabel>Shop in</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
