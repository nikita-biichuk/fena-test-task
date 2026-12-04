import type { ProblemFieldError } from '@fena-test-task/shared';

/**
 * Turns the issues of a zod error into the field list of a problem details body: each path is
 * joined with dots, after an optional prefix for a value that was checked on its own.
 */
export function zodFieldErrors(
  error: unknown,
  pathPrefix: readonly string[] = [],
): ProblemFieldError[] {
  const issues = (error as { issues?: { path: PropertyKey[]; message: string }[] }).issues ?? [];
  return issues.map((issue) => ({
    path: [...pathPrefix, ...issue.path.map(String)].join('.'),
    message: issue.message,
  }));
}
