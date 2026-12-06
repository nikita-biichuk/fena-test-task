import { CURRENCIES, type Currency } from '@fena-test-task/shared';
import { useNavigate } from 'react-router';
import { pendingOrderIdOf } from '@/entities/account';
import { useShopper } from '@/entities/session';
import { updateAccountErrorMessage, useUpdateAccount } from '@/features/update-account';
import { orderPath } from '@/shared/config';
import { useMutationDialog } from '@/shared/lib/use-mutation-dialog';
import { toast } from '@/shared/ui/sonner';
import { CURRENCY_WORDS, CurrencyOption } from './currency-option';

/** A logged in customer's currency, saved to the account; guests pick a region instead. */
export function CurrencySwitch() {
  const shopper = useShopper();
  const navigate = useNavigate();
  const update = useUpdateAccount();
  const dialog = useMutationDialog(update);
  if (shopper.kind !== 'customer') return null;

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
          toast.error(updateAccountErrorMessage(error), {
            ...(orderId
              ? {
                  action: { label: 'View order', onClick: () => void navigate(orderPath(orderId)) },
                }
              : {}),
          });
        },
      },
    );
  }

  return (
    <div role="group" aria-label="Currency" className="flex gap-0.5 rounded-lg border p-0.5">
      {CURRENCIES.map((currency) => (
        <CurrencyOption
          key={currency}
          currency={currency}
          selected={currency === shopper.currency}
          dialog={dialog}
          pending={update.isPending}
          onConfirm={() => switchTo(currency)}
        />
      ))}
    </div>
  );
}
