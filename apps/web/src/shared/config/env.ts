import { z } from 'zod';

const envSchema = z.object({
  VITE_API_URL: z
    .string()
    .regex(/^(\/|https?:\/\/)/, 'must be a path such as /api or an http(s) URL')
    .transform((value) => value.replace(/\/+$/, ''))
    .default('http://localhost:8888/api'),
});

export function parseEnv(raw: Record<string, unknown>): { apiUrl: string } {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((issue) => `${issue.path.join('.')} ${issue.message}`);
    throw new Error(`Invalid environment configuration: ${problems.join('; ')}`);
  }
  return { apiUrl: parsed.data.VITE_API_URL };
}

const env = parseEnv(import.meta.env);

export const apiUrl: string = env.apiUrl;

/** It is a page of the API, so it is a plain link. */
export const queuesBoardUrl: string = `${apiUrl}/admin/queues/`;
