import { useState, type FormEvent } from 'react';
import { Loader2Icon } from 'lucide-react';
import type { CustomerLookupResponse } from '@fena-test-task/shared';
import { Button } from '@/shared/ui/button';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/shared/ui/field';
import { Input } from '@/shared/ui/input';
import { useLookupCustomer } from '../api/lookup-customer-mutation';
import { checkoutEmailSchema } from '../model/email-form';
import { checkoutErrorMessage } from '../model/messages';

interface EmailStepProps {
  initialEmail?: string | undefined;
  onFound: (identity: CustomerLookupResponse & { email: string }) => void;
}

/**
 * The guest's first checkout step: the email of an existing customer. An unknown email says so
 * plainly (the brief asks for it); the server limits how often anyone can ask.
 */
export function EmailStep({ initialEmail, onFound }: EmailStepProps) {
  const [email, setEmail] = useState(initialEmail ?? '');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const lookup = useLookupCustomer();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = checkoutEmailSchema.safeParse({ email });
    if (!parsed.success) {
      setFieldError('Enter a valid email address, such as name@example.com.');
      return;
    }
    setFieldError(null);
    lookup.mutate(parsed.data.email, {
      onSuccess: (customer) => onFound({ ...customer, email: parsed.data.email }),
    });
  }

  const error = fieldError ?? (lookup.isError ? checkoutErrorMessage(lookup.error) : null);

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <FieldGroup>
        <Field data-invalid={error ? true : undefined}>
          <FieldLabel htmlFor="checkout-email">Email address</FieldLabel>
          <Input
            id="checkout-email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            required
            placeholder="name@example.com"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              if (fieldError) setFieldError(null);
              if (lookup.isError) lookup.reset();
            }}
            aria-invalid={error ? true : undefined}
            aria-describedby={
              error ? 'checkout-email-hint checkout-email-error' : 'checkout-email-hint'
            }
            className="h-10 text-base"
          />
          <FieldDescription id="checkout-email-hint">
            Use the email registered with your account. It decides your currency and VAT.
          </FieldDescription>
          {error ? <FieldError id="checkout-email-error">{error}</FieldError> : null}
        </Field>
      </FieldGroup>
      <Button type="submit" size="lg" className="h-10 w-fit px-5" disabled={lookup.isPending}>
        {lookup.isPending ? (
          <>
            <Loader2Icon className="animate-spin" aria-hidden="true" />
            Checking
          </>
        ) : (
          'Continue'
        )}
      </Button>
    </form>
  );
}
