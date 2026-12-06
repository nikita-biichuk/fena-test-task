import { CUSTOMER_NAME_MAX_LENGTH } from '@fena-test-task/shared';
import type { AccountProfile } from '@/entities/account';
import { SupportLink } from '@/entities/support';
import { updateAccountErrorMessage } from '@/features/update-account';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { ErrorAlert } from '@/shared/ui/error-alert';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/shared/ui/field';
import { Input } from '@/shared/ui/input';
import { Spinner } from '@/shared/ui/spinner';
import { useProfileForm } from '../model/use-profile-form';
import { PendingOrderLink } from './pending-order-link';
import { RegionFields } from './region-fields';

/** Name, delivery country and currency, with one Save; the email is shown and cannot change. */
export function ProfileForm({ profile }: { profile: AccountProfile }) {
  const form = useProfileForm(profile);
  const { draft, dirty, edit, nameError: shownNameError, pendingOrderId: orderId } = form;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Your details</CardTitle>
        <CardDescription>
          Your delivery country and currency decide your prices and VAT at checkout.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form noValidate className="flex flex-col gap-5" onSubmit={form.submit}>
          <Field data-invalid={shownNameError ? true : undefined}>
            <FieldLabel htmlFor="account-name">Name</FieldLabel>
            <Input
              id="account-name"
              name="name"
              autoComplete="name"
              maxLength={CUSTOMER_NAME_MAX_LENGTH}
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
              Your email cannot be changed here. <SupportLink />
            </FieldDescription>
          </Field>

          <RegionFields draft={draft} edit={edit} />

          {orderId ? (
            <ErrorAlert>
              {updateAccountErrorMessage(form.saveError)}
              <PendingOrderLink orderId={orderId} />
            </ErrorAlert>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={!dirty || form.isPending}>
              {form.isPending ? <Spinner /> : null}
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
