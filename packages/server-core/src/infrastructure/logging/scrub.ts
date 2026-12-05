const EMAIL_PATTERN = /<?[^\s<>@"',;:()[\]]+@[^\s<>@"',;()[\]]+>?/g;

/** Key based redaction cannot see inside a string. */
export function scrubEmails(text: string): string {
  return text.replace(EMAIL_PATTERN, '[email]');
}
