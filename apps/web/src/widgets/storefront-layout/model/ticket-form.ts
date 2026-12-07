import {
  TICKET_MESSAGE_MAX_LENGTH,
  TICKET_SUBJECT_MAX_LENGTH,
  createTicketRequestSchema,
} from '@fena-test-task/shared';

export interface TicketFormValues {
  subject: string;
  message: string;
  email: string;
  orderId: string;
}

export type TicketFormField = 'subject' | 'message' | 'email';

export type TicketFormErrors = Partial<Record<TicketFormField, string>>;

/** How near the limit the "characters left" line starts to show. */
const NEAR_LIMIT_SHARE = 0.2;

const NAMES: Record<TicketFormField, string> = {
  subject: 'a subject',
  message: 'a message',
  email: 'your email address',
};

const LIMITS: Record<'subject' | 'message', number> = {
  subject: TICKET_SUBJECT_MAX_LENGTH,
  message: TICKET_MESSAGE_MAX_LENGTH,
};

/** The characters left of a limit once the text is near it; null while there is plenty of room. */
export function charactersLeft(length: number, max: number): number | null {
  const left = max - length;
  return left <= max * NEAR_LIMIT_SHARE ? left : null;
}

/** Checks the form with the server's own schema, so the two can never disagree; a guest also needs an email. */
export function validateTicketForm(values: TicketFormValues, guest: boolean): TicketFormErrors {
  const parsed = createTicketRequestSchema.safeParse({
    subject: values.subject,
    message: values.message,
    ...(guest ? { email: values.email.trim() } : {}),
  });
  const errors: TicketFormErrors = {};
  if (guest && values.email.trim() === '') errors.email = `Enter ${NAMES.email}.`;
  if (parsed.success) return errors;
  for (const issue of parsed.error.issues) {
    const field = issue.path[0];
    if (field !== 'subject' && field !== 'message' && field !== 'email') continue;
    if (errors[field]) continue;
    if (field === 'email') errors.email = 'Enter a valid email address, such as name@example.com.';
    else if (issue.code === 'too_big') errors[field] = `Use at most ${LIMITS[field]} characters.`;
    else errors[field] = `Enter ${NAMES[field]}.`;
  }
  return errors;
}

/** The request body: a guest's email only, and no order unless one was picked. */
export function ticketRequestBody(values: TicketFormValues, guest: boolean) {
  return {
    subject: values.subject.trim(),
    message: values.message.trim(),
    ...(guest ? { email: values.email.trim() } : {}),
    ...(!guest && values.orderId ? { orderId: values.orderId } : {}),
  };
}
