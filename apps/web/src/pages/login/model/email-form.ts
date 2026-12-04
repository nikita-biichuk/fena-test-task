import { loginLinkRequestSchema } from '@fena-test-task/shared';

/** The email field of the login form, checked with the same rule the API uses. */
export const emailFormSchema = loginLinkRequestSchema.pick({ email: true });
