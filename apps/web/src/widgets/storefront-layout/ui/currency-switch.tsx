import { useRef, useState } from 'react';
import { CURRENCIES, type Currency } from '@fena-test-task/shared';
import { Link, useNavigate } from 'react-router';
import { pendingOrderIdOf } from '@/entities/account';
import { useShopper } from '@/entities/session';
import { updateAccountErrorMessage, useUpdateAccount } from '@/features/update-account';
import { COUNTRY_LABELS, CURRENCY_SYMBOLS, orderPath, routePaths } from '@/shared/config';
import { useMutationDialog } from '@/shared/lib/use-mutation-dialog';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import {
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
} from '@/shared/ui/dropdown-menu';
import { toast } from '@/shared/ui/sonner';
import { ShopInMenu } from './shop-in-menu';

const CURRENCY_WORDS: Record<Currency, { name: string; plural: string }> = {
  GBP: { name: 'Pounds', plural: 'pounds' },
  EUR: { name: 'Euros', plural: 'euros' },
};

function useCurrencySwitch(current: Currency | null) {
  const navigate = useNavigate();
  const update = useUpdateAccount();
  const [target, setTarget] = useState<Currency | null>(null);
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const dialog = useMutationDialog(update, () => setTarget(null));

  function choose(currency: Currency) {
    if (currency === current) return;
    setTarget(currency);
    dialog.change(true);
  }

  function switchTo(currency: Currency) {
    update.mutate(
      { orderCurrency: currency },
      {
        onSuccess: () => {
          dialog.close();
          toast.success(`Your next orders will be in ${CURRENCY_WORDS[currency].plural}`);
        },
        onError: (error) => {
          dialog.close();
          const orderId = pendingOrderIdOf(error);
          toast.error(
            updateAccountErrorMessage(error),
            orderId
              ? {
                  action: { label: 'View order', onClick: () => void navigate(orderPath(orderId)) },
                }
              : undefined,
          );
        },
      },
    );
  }

  return { target, dialog, menuTrigger, choose, switchTo, pending: update.isPending };
}

/** A logged in customer's currency, saved to the account after a confirm; guests pick a region instead. */
export function CurrencySwitch() {
  const shopper = useShopper();
  const { target, dialog, menuTrigger, choose, switchTo, pending } = useCurrencySwitch(
    shopper.kind === 'customer' ? shopper.currency : null,
  );
  if (shopper.kind !== 'customer') return null;

  const words = target ? CURRENCY_WORDS[target] : null;
  return (
    <>
      <ShopInMenu
        triggerRef={menuTrigger}
        label={`Shop in: ${COUNTRY_LABELS[shopper.country]}, ${shopper.currency}. Change currency`}
      >
        <DropdownMenuRadioGroup
          value={shopper.currency}
          onValueChange={(value) => choose(value as Currency)}
        >
          {CURRENCIES.map((currency) => (
            <DropdownMenuRadioItem key={currency} value={currency}>
              {CURRENCY_WORDS[currency].name} ({CURRENCY_SYMBOLS[currency]} {currency})
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        {/* The delivery country changes only in Settings, where its rules are explained. */}
        <DropdownMenuItem asChild>
          <Link to={routePaths.accountSettings}>Change delivery country</Link>
        </DropdownMenuItem>
      </ShopInMenu>
      {target && words ? (
        <ConfirmDialog
          open={dialog.open}
          onOpenChange={dialog.change}
          returnFocusRef={menuTrigger}
          confirmVariant="default"
          title={`Shop in ${words.plural}?`}
          description={`Your next orders will be in ${words.plural}. Orders you already placed keep the currency they were placed in.`}
          confirmLabel={`Switch to ${words.plural}`}
          pending={pending}
          onConfirm={() => switchTo(target)}
        />
      ) : null}
    </>
  );
}
