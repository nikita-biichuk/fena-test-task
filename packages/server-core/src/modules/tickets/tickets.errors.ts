import type { TicketErrorCode } from '@fena-test-task/shared';
import { ConflictError, NotFoundError, UnprocessableError } from '../../infrastructure/errors';

export class TicketNotFoundError extends NotFoundError {
  constructor() {
    super('Ticket not found.');
  }
}

export class TicketAlreadyClosedError extends ConflictError {
  constructor() {
    super('This ticket is already closed.', {
      code: 'TICKET_ALREADY_CLOSED' satisfies TicketErrorCode,
    });
  }
}

export class TicketNotClosedError extends ConflictError {
  constructor() {
    super('This ticket is not closed.', { code: 'TICKET_NOT_CLOSED' satisfies TicketErrorCode });
  }
}

/** Another admin changed the ticket between a refused update and the re-read. */
export class TicketChangedError extends ConflictError {
  constructor() {
    super('This ticket was just changed by someone else. Reload it and try again.');
  }
}

/** Its text and address are gone, so there is nothing left to reopen. */
export class TicketAnonymisedError extends ConflictError {
  constructor() {
    super('This ticket was anonymised and cannot be reopened.', {
      code: 'TICKET_ANONYMISED' satisfies TicketErrorCode,
    });
  }
}

/** The placeholder of a deleted account can never receive mail, so it cannot be a sender. */
export class TicketEmailNotAllowedError extends UnprocessableError {
  constructor() {
    super('Use an email address that can receive mail.', {
      code: 'TICKET_EMAIL_NOT_ALLOWED' satisfies TicketErrorCode,
      errors: [{ path: 'email', message: 'Use an email address that can receive mail.' }],
    });
  }
}

export class TicketOrderNeedsLoginError extends UnprocessableError {
  constructor() {
    super('Log in to link an order to your message.', {
      code: 'TICKET_ORDER_NEEDS_LOGIN' satisfies TicketErrorCode,
      errors: [{ path: 'orderId', message: 'Log in to link an order to your message.' }],
    });
  }
}
