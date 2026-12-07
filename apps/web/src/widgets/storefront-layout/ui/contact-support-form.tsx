import { useState, type FormEvent } from 'react';
import {
  TICKET_MESSAGE_MAX_LENGTH,
  TICKET_SUBJECT_MAX_LENGTH,
  formatMoney,
  orderReference,
} from '@fena-test-task/shared';
import type { OrderSummary } from '@/entities/order';
import { formatDateTime } from '@/shared/lib/time';
import { DialogFooter } from '@/shared/ui/dialog';
import { DialogSubmit } from '@/shared/ui/dialog-submit';
import { ErrorAlert } from '@/shared/ui/error-alert';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/shared/ui/field';
import { Input } from '@/shared/ui/input';
import { OptionSelect } from '@/shared/ui/option-select';
import { Textarea } from '@/shared/ui/textarea';
import { useCreateTicket } from '../api/create-ticket-mutation';
import { ticketErrorMessage, ticketFieldErrors } from '../model/ticket-error';
import {
  charactersLeft,
  ticketRequestBody,
  validateTicketForm,
  type TicketFormErrors,
  type TicketFormValues,
} from '../model/ticket-form';

interface ContactSupportFormProps {
  /** The logged in customer's email, shown and not editable; null for a guest. */
  accountEmail: string | null;
  /** The customer's orders, newest first; empty for a guest or while they load. */
  orders: readonly OrderSummary[];
  /** True while a customer's orders load; Send waits, so the page's order is not dropped unseen. */
  ordersLoading: boolean;
  /** An order to start with, such as the one on the page behind the form. */
  initialOrderId: string;
  onSent: (reference: string) => void;
}

function CharacterCount({ id, length, max }: { id: string; length: number; max: number }) {
  const left = charactersLeft(length, max);
  return (
    <FieldDescription id={id} aria-live="polite">
      {left === null
        ? `At most ${max} characters.`
        : `${left} ${left === 1 ? 'character' : 'characters'} left.`}
    </FieldDescription>
  );
}

function orderOption(order: OrderSummary) {
  return {
    value: order.id,
    label: `Order ${orderReference(order.id)}, ${formatDateTime(order.createdAt)}, ${formatMoney(order.totalMinor, order.currency)}`,
  };
}

/** The ticket form: a guest gives an email, a customer's is their account's and read only. */
export function ContactSupportForm({
  accountEmail,
  orders,
  ordersLoading,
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
  const errors: TicketFormErrors = { ...ticketFieldErrors(create.error), ...clientErrors };
  const set = (field: keyof TicketFormValues, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setClientErrors((current) => ({ ...current, [field]: undefined }));
    if (create.isError) create.reset();
  };
  // An order that is not in the list (a guest's link to somebody else's order) is never sent.
  const orderId = orders.some((order) => order.id === values.orderId) ? values.orderId : '';

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = validateTicketForm(values, guest);
    setClientErrors(found);
    if (Object.keys(found).length > 0) return;
    create.mutate(ticketRequestBody({ ...values, orderId }, guest), {
      onSuccess: ({ reference }) => onSent(reference),
    });
  }

  const showMessageError =
    create.isError && Object.keys(ticketFieldErrors(create.error)).length === 0;
  const describedBy = (field: string, error?: string) =>
    error ? `${field}-count ${field}-error` : `${field}-count`;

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

        <Field data-invalid={errors.subject ? true : undefined}>
          <FieldLabel htmlFor="support-subject">Subject</FieldLabel>
          <Input
            id="support-subject"
            required
            maxLength={TICKET_SUBJECT_MAX_LENGTH}
            value={values.subject}
            onChange={(event) => set('subject', event.target.value)}
            aria-invalid={errors.subject ? true : undefined}
            aria-describedby={describedBy('support-subject', errors.subject)}
          />
          <CharacterCount
            id="support-subject-count"
            length={values.subject.length}
            max={TICKET_SUBJECT_MAX_LENGTH}
          />
          {errors.subject ? (
            <FieldError id="support-subject-error">{errors.subject}</FieldError>
          ) : null}
        </Field>

        <Field data-invalid={errors.message ? true : undefined}>
          <FieldLabel htmlFor="support-message">Message</FieldLabel>
          <Textarea
            id="support-message"
            required
            rows={5}
            maxLength={TICKET_MESSAGE_MAX_LENGTH}
            value={values.message}
            onChange={(event) => set('message', event.target.value)}
            aria-invalid={errors.message ? true : undefined}
            aria-describedby={describedBy('support-message', errors.message)}
            className="max-h-60"
          />
          <CharacterCount
            id="support-message-count"
            length={values.message.length}
            max={TICKET_MESSAGE_MAX_LENGTH}
          />
          {errors.message ? (
            <FieldError id="support-message-error">{errors.message}</FieldError>
          ) : null}
        </Field>

        {!guest && orders.length > 0 ? (
          <Field>
            <FieldLabel htmlFor="support-order">Order (optional)</FieldLabel>
            <OptionSelect
              id="support-order"
              value={orderId}
              onChange={(value) => set('orderId', value)}
              emptyLabel="No order"
              options={orders.map(orderOption)}
            />
          </Field>
        ) : null}
      </FieldGroup>
      <DialogFooter>
        <DialogSubmit pending={create.isPending} disabled={ordersLoading}>
          {create.isPending ? 'Sending' : 'Send message'}
        </DialogSubmit>
      </DialogFooter>
    </form>
  );
}
