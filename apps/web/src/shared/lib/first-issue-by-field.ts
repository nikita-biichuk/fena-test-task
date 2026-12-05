interface IssueSource {
  issues: readonly { path: readonly PropertyKey[]; message: string }[];
}

/** Picks the first issue per field, by the first step of its path. */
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
