import { z } from 'zod';

/** Placeholder contract kept for the web shell. Real schemas live in the files beside it. */
export const appInfoSchema = z.object({
  name: z.string().min(1),
  status: z.literal('ok'),
});

/** Type of the placeholder contract, inferred from `appInfoSchema`. */
export type AppInfo = z.infer<typeof appInfoSchema>;

/** Product name shared by the backend and the web app. */
export const APP_NAME = 'fena';
