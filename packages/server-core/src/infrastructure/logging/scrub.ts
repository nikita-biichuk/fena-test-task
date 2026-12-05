// An email shaped token, with or without the `<...>` SMTP servers put around it.
const EMAIL_PATTERN = /<?[^\s<>@"',;:()[\]]+@[^\s<>@"',;()[\]]+>?/g;

/** Replaces every email address in free text with `[email]`. Key based redaction cannot see inside a string. */
export function scrubEmails(text: string): string {
  return text.replace(EMAIL_PATTERN, '[email]');
}
