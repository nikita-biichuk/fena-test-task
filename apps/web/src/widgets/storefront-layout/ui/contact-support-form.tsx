import { useState, type FormEvent } from 'react';
import { TICKET_MESSAGE_MAX_LENGTH, TICKET_SUBJECT_MAX_LENGTH } from '@fena-test-task/shared';
import { DialogFooter } from '@/shared/ui/dialog';
import { DialogSubmit } from '@/shared/ui/dialog-submit';
import { ErrorAlert } from '@/shared/ui/error-alert';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/shared/ui/field';
import { Input } from '@/shared/ui/input';
import { useCreateTicket } from '../api/create-ticket-mutation';
import { ticketErrorMessage, ticketFieldErrors } from '../model/ticket-error';
import {
  ticketRequestBody,
  validateTicketForm,
  type TicketFormErrors,
  type TicketFormValues,
} from '../model/ticket-form';
import { CountedField } from './counted-field';
import { OrderCombobox } from './order-combobox';

interface ContactSupportFormProps {
  /** The logged in customer's email, shown and not editable; null for a guest. */
  accountEmail: string | null;
  /** An order to start with, such as the one on the page behind the form; ignored for a guest. */
  initialOrderId: string;
  onSent: (reference: string) => void;
}

/** The ticket form: a guest gives an email, a customer's is their account's and read only. */
export function ContactSupportForm({
  accountEmail,
  initialOrderId,
  onSent,
}: ContactSupportFormProps) {
  const guest = accountEmail === null;
  const [values, setValues] = useState<TicketFormValues>({
    subject: '',
    message: '',
    email: '',
    orderId: initialOrderId,
  });
  const [clientErrors, setClientErrors] = useState<TicketFormErrors>({});
  const create = useCreateTicket();
  const serverErrors = ticketFieldErrors(create.error);
  const errors: TicketFormErrors = { ...serverErrors, ...clientErrors };
  const set = (field: keyof TicketFormValues, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setClientErrors((current) => ({ ...current, [field]: undefined }));
    if (create.isError) create.reset();
  };

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = validateTicketForm(values, guest);
    setClientErrors(found);
    if (Object.keys(found).length > 0) return;
    create.mutate(ticketRequestBody(values, guest), {
      onSuccess: ({ reference }) => onSent(reference),
    });
  }

  const showMessageError = create.isError && Object.keys(serverErrors).length === 0;

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      {showMessageError ? <ErrorAlert>{ticketErrorMessage(create.error)}</ErrorAlert> : null}
      <FieldGroup className="gap-4">
        {guest ? (
          <Field data-invalid={errors.email ? true : undefined}>
            <FieldLabel htmlFor="support-email">Your email address</FieldLabel>
            <Input
              id="support-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              required
              placeholder="name@example.com"
              value={values.email}
              onChange={(event) => set('email', event.target.value)}
              aria-invalid={errors.email ? true : undefined}
              aria-describedby={
                errors.email ? 'support-email-hint support-email-error' : 'support-email-hint'
              }
            />
            <FieldDescription id="support-email-hint">
              We answer by email. It is not checked, so type it carefully.
            </FieldDescription>
            {errors.email ? <FieldError id="support-email-error">{errors.email}</FieldError> : null}
          </Field>
        ) : (
          <Field>
            <FieldLabel htmlFor="support-account-email">Your email address</FieldLabel>
            <Input
              id="support-account-email"
              type="email"
              readOnly
              value={accountEmail}
              aria-describedby="support-account-email-hint"
            />
            <FieldDescription id="support-account-email-hint">
              The email of your account. We answer there.
            </FieldDescription>
          </Field>
        )}

        <CountedField
          id="support-subject"
          label="Subject"
          value={values.subject}
          max={TICKET_SUBJECT_MAX_LENGTH}
          error={errors.subject}
          onChange={(value) => set('subject', value)}
        />

        <CountedField
          multiline
          id="support-message"
          label="Message"
          value={values.message}
          max={TICKET_MESSAGE_MAX_LENGTH}
          error={errors.message}
          onChange={(value) => set('message', value)}
        />

        {guest ? null : (
          <Field>
            <FieldLabel htmlFor="support-order">Order (optional)</FieldLabel>
            <OrderCombobox
              id="support-order"
              value={values.orderId}
              onChange={(orderId) => set('orderId', orderId)}
            />
          </Field>
        )}
      </FieldGroup>
      <DialogFooter>
        <DialogSubmit pending={create.isPending}>
          {create.isPending ? 'Sending' : 'Send message'}
        </DialogSubmit>
      </DialogFooter>
    </form>
  );
}
