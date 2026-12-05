import { z } from 'zod';

const envSchema = z.object({
  /** Where the API lives: a path on this origin (the dev server proxies it) or a full http(s) URL. */
  VITE_API_URL: z
    .string()
    .regex(/^(\/|https?:\/\/)/, 'must be a path such as /api or an http(s) URL')
    .transform((value) => value.replace(/\/+$/, ''))
    .default('/api'),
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

/** Base path of the API (`VITE_API_URL`, default `/api`). The dev server proxies it, so browser and API share one origin. */
export const apiUrl: string = env.apiUrl;

/** Where Bull Board is served by the API, behind the admin guard. It is a page of the API, so it is a plain link. */
export const queuesBoardUrl: string = `${apiUrl}/admin/queues/`;
