/** The part of a zod error this helper reads: its issues, each with a path and a message. */
interface IssueSource {
  issues: readonly { path: readonly PropertyKey[]; message: string }[];
}

/**
 * The first message per form field from a failed zod parse. An issue belongs to a field when the
 * first step of its path is that field's name; issues about any other path are left out.
 */
export function firstIssueByField<Field extends string>(
  error: IssueSource,
  fields: readonly Field[],
): Partial<Record<Field, string>> {
  const found: Partial<Record<Field, string>> = {};
  for (const issue of error.issues) {
    const field = fields.find((candidate) => candidate === issue.path[0]);
    if (field !== undefined) found[field] ??= issue.message;
  }
  return found;
}
