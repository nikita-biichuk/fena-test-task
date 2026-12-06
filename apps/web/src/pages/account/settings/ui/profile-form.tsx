import { useState } from 'react';
import { COUNTRIES, CURRENCIES } from '@fena-test-task/shared';
import { pendingOrderIdOf, type AccountProfile } from '@/entities/account';
import { updateAccountErrorMessage, useUpdateAccount } from '@/features/update-account';
import { hasFieldErrors, serverFieldErrors } from '@/shared/api';
import { COUNTRY_LABELS, CURRENCY_LABELS } from '@/shared/config';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { ErrorAlert } from '@/shared/ui/error-alert';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/shared/ui/field';
import { Input } from '@/shared/ui/input';
import { OptionSelect } from '@/shared/ui/option-select';
import { Spinner } from '@/shared/ui/spinner';
import { toast } from '@/shared/ui/sonner';
import {
  changesOf,
  draftWith,
  mergeEdits,
  nameIssueOf,
  type SettingsDraft,
} from '../model/settings-form';
import { PendingOrderLink } from './pending-order-link';

const COUNTRY_OPTIONS = COUNTRIES.map((value) => ({ value, label: COUNTRY_LABELS[value] }));
const CURRENCY_OPTIONS = CURRENCIES.map((value) => ({ value, label: CURRENCY_LABELS[value] }));

/** Name, delivery country and currency, with one Save; the email is shown and cannot change. */
export function ProfileForm({ profile }: { profile: AccountProfile }) {
  const [edits, setEdits] = useState<Partial<SettingsDraft>>({});
  const [nameError, setNameError] = useState<string | null>(null);
  const save = useUpdateAccount();
  const draft = draftWith(profile, edits);
  const changes = changesOf(draft, profile);
  const dirty = Object.keys(changes).length > 0;
  const orderId = pendingOrderIdOf(save.error);
  const serverNameError = serverFieldErrors(save.error)['name'];
  const shownNameError = nameError ?? serverNameError ?? null;

  function edit(next: Partial<SettingsDraft>) {
    setEdits((current) => mergeEdits(current, next, profile));
    setNameError(null);
    if (save.isError) save.reset();
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const issue = nameIssueOf(draft);
    if (issue) {
      setNameError(issue);
      return;
    }
    if (!dirty) return;
    save.mutate(changes, {
      onSuccess: () => {
        setEdits({});
        toast.success('Settings saved');
      },
      // A refusal or a bad field is shown in the form; anything else has no form around it.
      onError: (error) => {
        if (pendingOrderIdOf(error) || hasFieldErrors(error)) return;
        toast.error(updateAccountErrorMessage(error));
      },
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Your details</CardTitle>
        <CardDescription>
          Your delivery country and currency decide your prices and VAT at checkout.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form noValidate className="flex flex-col gap-5" onSubmit={submit}>
          <Field data-invalid={shownNameError ? true : undefined}>
            <FieldLabel htmlFor="account-name">Name</FieldLabel>
            <Input
              id="account-name"
              name="name"
              autoComplete="name"
              maxLength={120}
              value={draft.name}
              aria-invalid={shownNameError ? true : undefined}
              aria-describedby={shownNameError ? 'account-name-error' : undefined}
              onChange={(event) => edit({ name: event.target.value })}
            />
            {shownNameError ? (
              <FieldError id="account-name-error">{shownNameError}</FieldError>
            ) : null}
          </Field>

          <Field>
            <FieldLabel htmlFor="account-email">Email</FieldLabel>
            <Input
              id="account-email"
              value={profile.email}
              readOnly
              aria-describedby="account-email-note"
              className="bg-muted"
            />
            <FieldDescription id="account-email-note">
              Contact support to change your email.
            </FieldDescription>
          </Field>

          <div className="grid gap-5 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="account-country">Delivery country</FieldLabel>
              <OptionSelect
                id="account-country"
                value={draft.deliveryCountry}
                options={COUNTRY_OPTIONS}
                onChange={(value) =>
                  edit({ deliveryCountry: value as SettingsDraft['deliveryCountry'] })
                }
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="account-currency">Currency</FieldLabel>
              <OptionSelect
                id="account-currency"
                value={draft.orderCurrency}
                options={CURRENCY_OPTIONS}
                onChange={(value) =>
                  edit({ orderCurrency: value as SettingsDraft['orderCurrency'] })
                }
              />
            </Field>
          </div>

          {orderId ? (
            <ErrorAlert>
              {updateAccountErrorMessage(save.error)}
              <PendingOrderLink orderId={orderId} />
            </ErrorAlert>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={!dirty || save.isPending}>
              {save.isPending ? <Spinner /> : null}
              Save changes
            </Button>
            <p className="text-sm text-muted-foreground">
              {dirty ? 'You have unsaved changes.' : 'Nothing to save.'}
            </p>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
