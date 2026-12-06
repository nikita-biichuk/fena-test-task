import type { EmailErrorCode } from '@fena-test-task/shared';
import { ConflictError } from '../../../infrastructure/errors';

export class EmailRecipientDeletedError extends ConflictError {
  constructor() {
    super('The recipient deleted their account, so this email cannot be sent.', {
      code: 'EMAIL_RECIPIENT_DELETED' satisfies EmailErrorCode,
    });
  }
}
