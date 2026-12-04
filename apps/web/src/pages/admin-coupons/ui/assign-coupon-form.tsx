import { useState } from 'react';
import { CircleCheckIcon, Loader2Icon, TriangleAlertIcon } from 'lucide-react';
import { MAX_COUPON_ASSIGN_BATCH, assignCouponRequestSchema } from '@fena-test-task/shared';
import { isApiError } from '@/shared/api';
import { Alert, AlertDescription } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/shared/ui/field';
import { Textarea } from '@/shared/ui/textarea';
import { useAssignCoupon } from '../api/admin-coupons-api';
import { couponErrorMessage } from '../model/messages';

/** Splits what an admin typed (one email per line, or separated by commas or spaces) into a list of emails. */
export function splitEmails(text: string): string[] {
  return [
    ...new Set(
      text
        .split(/[\s,;]+/)
        .map((part) => part.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
}

/** Assign a coupon to customers by email. An email that belongs to no customer is refused by name and nothing is assigned. */
export function AssignCouponForm({ couponId, expired }: { couponId: string; expired: boolean }) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | undefined>();
  const assign = useAssignCoupon(couponId);
  const serverMessage =
    isApiError(assign.error, 'VALIDATION_FAILED') && Array.isArray(assign.error.body['errors'])
      ? ((assign.error.body['errors'] as { message?: string }[])[0]?.message ??
        assign.error.message)
      : undefined;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const emails = splitEmails(text);
    const parsed = assignCouponRequestSchema.safeParse({ emails });
    if (!parsed.success) {
      setError(
        emails.length === 0
          ? 'Enter at least one email.'
          : emails.length > MAX_COUPON_ASSIGN_BATCH
            ? `Assign at most ${MAX_COUPON_ASSIGN_BATCH} customers at a time.`
            : 'One of these is not a valid email address.',
      );
      return;
    }
    setError(undefined);
    assign.mutate(parsed.data.emails, { onSuccess: () => setText('') });
  }

  const shown = error ?? serverMessage;
  return (
    <form className="flex flex-col gap-3" noValidate onSubmit={submit}>
      <Field data-invalid={shown ? true : undefined}>
        <FieldLabel htmlFor="assign-emails">Customer emails</FieldLabel>
        <Textarea
          id="assign-emails"
          value={text}
          rows={3}
          placeholder="ada@example.com, grace@example.com"
          aria-invalid={shown ? true : undefined}
          aria-describedby="assign-emails-help"
          onChange={(event) => {
            setText(event.target.value);
            setError(undefined);
            if (assign.isError || assign.isSuccess) assign.reset();
          }}
        />
        <FieldDescription id="assign-emails-help">
          One email per line, or separated by commas. Each must belong to a customer.
          {expired ? ' This coupon is expired, so assigning it changes nothing yet.' : ''}
        </FieldDescription>
        {shown ? <FieldError>{shown}</FieldError> : null}
      </Field>
      {assign.isError && !serverMessage ? (
        <Alert variant="destructive" role="alert">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertDescription>{couponErrorMessage(assign.error)}</AlertDescription>
        </Alert>
      ) : null}
      <div aria-live="polite" className="empty:hidden">
        {assign.isSuccess ? (
          <Alert>
            <CircleCheckIcon aria-hidden="true" />
            <AlertDescription>
              Done. These customers can use the coupon now. Customers who already had it were
              skipped.
            </AlertDescription>
          </Alert>
        ) : null}
      </div>
      <div>
        <Button type="submit" disabled={assign.isPending}>
          {assign.isPending ? <Loader2Icon className="animate-spin" aria-hidden="true" /> : null}
          Assign coupon
        </Button>
      </div>
    </form>
  );
}
