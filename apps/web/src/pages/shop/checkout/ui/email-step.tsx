import { useState, type FormEvent } from 'react';
import { customerLookupRequestSchema } from '@fena-test-task/shared';
import { SupportLink } from '@/entities/support';
import { isApiError } from '@/shared/api';
import { Button } from '@/shared/ui/button';
import { EmailField } from '@/shared/ui/email-field';
import { FieldGroup } from '@/shared/ui/field';
import { Spinner } from '@/shared/ui/spinner';
import { useLookupCustomer } from '../api/lookup-customer-mutation';
import type { Identity } from '../model/identity';
import { checkoutErrorMessage } from '../model/messages';

interface EmailStepProps {
  initialEmail?: string | undefined;
  onFound: (identity: Identity) => void;
}

/** Looks up the guest's account email; an unknown email says so plainly. */
export function EmailStep({ initialEmail, onFound }: EmailStepProps) {
  const [email, setEmail] = useState(initialEmail ?? '');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const lookup = useLookupCustomer();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = customerLookupRequestSchema.safeParse({ email });
    if (!parsed.success) {
      setFieldError('Enter a valid email address, such as name@example.com.');
      return;
    }
    setFieldError(null);
    lookup.mutate(parsed.data.email, {
      onSuccess: (customer) => onFound({ ...customer, email: parsed.data.email }),
    });
  }

  const error =
    fieldError ??
    (lookup.isError ? (
      <>
        {checkoutErrorMessage(lookup.error)}{' '}
        {isApiError(lookup.error, 'ACCOUNT_SUSPENDED') ? <SupportLink /> : null}
      </>
    ) : null);

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <FieldGroup>
        <EmailField
          id="checkout-email"
          value={email}
          hint="Use the email registered with your account. It decides your currency and VAT."
          error={error}
          onChange={(value) => {
            setEmail(value);
            if (fieldError) setFieldError(null);
            if (lookup.isError) lookup.reset();
          }}
        />
      </FieldGroup>
      <Button type="submit" size="lg" className="w-fit" disabled={lookup.isPending}>
        {lookup.isPending ? (
          <>
            <Spinner />
            Checking
          </>
        ) : (
          'Continue'
        )}
      </Button>
    </form>
  );
}
