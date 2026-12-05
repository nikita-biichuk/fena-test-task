import { loginLinkRequestSchema } from '@fena-test-task/shared';

export const emailFormSchema = loginLinkRequestSchema.pick({ email: true });
