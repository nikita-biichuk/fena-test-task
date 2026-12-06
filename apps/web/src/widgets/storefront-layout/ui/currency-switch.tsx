import { CURRENCIES, type Currency } from '@fena-test-task/shared';
import { useNavigate } from 'react-router';
import { pendingOrderIdOf } from '@/entities/account';
import { useShopper } from '@/entities/session';
import { updateAccountErrorMessage, useUpdateAccount } from '@/features/update-account';
import { CURRENCY_SYMBOLS, orderPath } from '@/shared/config';
import { useMutationDialog } from '@/shared/lib/use-mutation-dialog';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { toast } from '@/shared/ui/sonner';

const CURRENCY_WORDS: Record<Currency, { name: string; plural: string }> = {
  GBP: { name: 'Pounds', plural: 'pounds' },
  EUR: { name: 'Euros', plural: 'euros' },
};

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
      {CURRENCIES.map((currency) => {
        const words = CURRENCY_WORDS[currency];
        const label = `${words.name} (${currency})`;
        if (currency === shopper.currency) {
          return (
            <Button
              key={currency}
              type="button"
              variant="selected"
              size="sm"
              className="min-w-8 px-2"
              aria-pressed="true"
              aria-label={label}
            >
              <span aria-hidden="true">{CURRENCY_SYMBOLS[currency]}</span>
            </Button>
          );
        }
        return (
          <ConfirmDialog
            key={currency}
            open={dialog.open}
            onOpenChange={dialog.change}
            confirmVariant="default"
            trigger={
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="min-w-8 px-2"
                aria-pressed="false"
                aria-label={label}
              >
                <span aria-hidden="true">{CURRENCY_SYMBOLS[currency]}</span>
              </Button>
            }
            title={`Shop in ${words.plural}?`}
            description={`Your next orders will be in ${words.plural}. Orders you already placed keep the currency they were placed in.`}
            confirmLabel={`Switch to ${words.plural}`}
            pending={update.isPending}
            onConfirm={() => switchTo(currency)}
          />
        );
      })}
    </div>
  );
}
