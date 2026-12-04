import { z } from 'zod';

/** Placeholder contract. Real schemas arrive with the features that use them. */
export const appInfoSchema = z.object({
  name: z.string().min(1),
  status: z.literal('ok'),
});

export type AppInfo = z.infer<typeof appInfoSchema>;

export const APP_NAME = 'fena';
