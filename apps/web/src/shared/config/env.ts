import { z } from 'zod';

const envSchema = z.object({
  /** Where the API lives: a full http(s) URL such as http://localhost:8888/api, or a path on this origin. */
  VITE_API_URL: z
    .string()
    .regex(/^(\/|https?:\/\/)/, 'must be a path such as /api or an http(s) URL')
    .transform((value) => value.replace(/\/+$/, ''))
    .default('http://localhost:8888/api'),
});

/** Validates the `import.meta.env` values the app reads. Throws an error naming each invalid variable. */
export function parseEnv(raw: Record<string, unknown>): { apiUrl: string } {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((issue) => `${issue.path.join('.')} ${issue.message}`);
    throw new Error(`Invalid environment configuration: ${problems.join('; ')}`);
  }
  return { apiUrl: parsed.data.VITE_API_URL };
}

const env = parseEnv(import.meta.env);

/** Base URL of the API (`VITE_API_URL`, default `http://localhost:8888/api`). */
export const apiUrl: string = env.apiUrl;

/** Where Bull Board is served by the API, behind the admin guard. It is a page of the API, so it is a plain link. */
export const queuesBoardUrl: string = `${apiUrl}/admin/queues/`;
