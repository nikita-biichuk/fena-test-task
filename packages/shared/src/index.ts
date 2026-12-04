import { z } from 'zod';

/** Placeholder contract. Real schemas arrive with the features that use them. */
export const appInfoSchema = z.object({
  name: z.string().min(1),
  status: z.literal('ok'),
});

/** Type of the placeholder contract, inferred from `appInfoSchema`. */
export type AppInfo = z.infer<typeof appInfoSchema>;

/** Product name shared by the backend and the web app. */
export const APP_NAME = 'fena';
