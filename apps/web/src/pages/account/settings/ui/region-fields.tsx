import { COUNTRIES, CURRENCIES } from '@fena-test-task/shared';
import { COUNTRY_LABELS, CURRENCY_LABELS } from '@/shared/config';
import { Field, FieldLabel } from '@/shared/ui/field';
import { OptionSelect } from '@/shared/ui/option-select';
import type { SettingsDraft } from '../model/settings-form';

const COUNTRY_OPTIONS = COUNTRIES.map((value) => ({ value, label: COUNTRY_LABELS[value] }));
const CURRENCY_OPTIONS = CURRENCIES.map((value) => ({ value, label: CURRENCY_LABELS[value] }));

/** The delivery country and currency selects of the settings form. */
export function RegionFields({
  draft,
  edit,
}: {
  draft: SettingsDraft;
  edit: (next: Partial<SettingsDraft>) => void;
}) {
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field>
        <FieldLabel htmlFor="account-country">Delivery country</FieldLabel>
        <OptionSelect
          id="account-country"
          value={draft.deliveryCountry}
          options={COUNTRY_OPTIONS}
          onChange={(value) => edit({ deliveryCountry: value as SettingsDraft['deliveryCountry'] })}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="account-currency">Currency</FieldLabel>
        <OptionSelect
          id="account-currency"
          value={draft.orderCurrency}
          options={CURRENCY_OPTIONS}
          onChange={(value) => edit({ orderCurrency: value as SettingsDraft['orderCurrency'] })}
        />
      </Field>
    </div>
  );
}
