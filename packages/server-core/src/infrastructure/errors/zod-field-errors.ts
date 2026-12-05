import type { ProblemFieldError } from '@fena-test-task/shared';

/** Maps zod issues to dotted field paths, with an optional prefix for a value checked alone. */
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
