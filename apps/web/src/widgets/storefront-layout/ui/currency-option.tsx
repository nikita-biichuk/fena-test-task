import type { Currency } from '@fena-test-task/shared';
import { CURRENCY_SYMBOLS } from '@/shared/config';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';

export const CURRENCY_WORDS: Record<Currency, { name: string; plural: string }> = {
  GBP: { name: 'Pounds', plural: 'pounds' },
  EUR: { name: 'Euros', plural: 'euros' },
};

interface CurrencyOptionProps {
  currency: Currency;
  selected: boolean;
  dialog: { open: boolean; change: (open: boolean) => void };
  pending: boolean;
  onConfirm: () => void;
}

/** The current currency as a pressed button, any other as a button that asks before switching. */
export function CurrencyOption({
  currency,
  selected,
  dialog,
  pending,
  onConfirm,
}: CurrencyOptionProps) {
  const words = CURRENCY_WORDS[currency];
  const label = `${words.name} (${currency})`;
  if (selected) {
    return (
      <Button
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
      pending={pending}
      onConfirm={onConfirm}
    />
  );
}
