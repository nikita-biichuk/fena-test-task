import { Field, FieldDescription, FieldError, FieldLabel } from '@/shared/ui/field';
import { Input } from '@/shared/ui/input';
import type { FieldName } from '../model/product-form';

interface PriceFieldsProps {
  gbp: string;
  eur: string;
  errors: Partial<Record<FieldName, string>>;
  onGbp: (value: string) => void;
  onEur: (value: string) => void;
}

/** The product's price in each currency, excluding VAT. An empty one means not sold in it. */
export function PriceFields({ gbp, eur, errors, onGbp, onEur }: PriceFieldsProps) {
  return (
    <fieldset className="grid gap-3 sm:grid-cols-2">
      <legend className="mb-1 text-sm font-medium">Prices, excluding VAT</legend>
      <Field data-invalid={errors.gbp ? true : undefined}>
        <FieldLabel htmlFor="product-price-gbp">Price in GBP (£)</FieldLabel>
        <Input
          id="product-price-gbp"
          inputMode="decimal"
          value={gbp}
          placeholder="Not sold in GBP"
          aria-invalid={errors.gbp ? true : undefined}
          onChange={(event) => onGbp(event.target.value)}
        />
        {errors.gbp ? <FieldError>{errors.gbp}</FieldError> : null}
      </Field>
      <Field data-invalid={errors.eur ? true : undefined}>
        <FieldLabel htmlFor="product-price-eur">Price in EUR (€)</FieldLabel>
        <Input
          id="product-price-eur"
          inputMode="decimal"
          value={eur}
          placeholder="Not sold in EUR"
          aria-invalid={errors.eur ? true : undefined}
          onChange={(event) => onEur(event.target.value)}
        />
        {errors.eur ? <FieldError>{errors.eur}</FieldError> : null}
      </Field>
      <FieldDescription className="sm:col-span-2">
        Leave a price empty to stop selling the product in that currency.
      </FieldDescription>
      {errors.priceList ? (
        <FieldError className="sm:col-span-2">{errors.priceList}</FieldError>
      ) : null}
    </fieldset>
  );
}
