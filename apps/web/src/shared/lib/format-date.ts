const dateTime = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

/** A date and time for people, such as `4 Dec 2026, 10:15`. Takes an ISO string. */
export function formatDateTime(iso: string): string {
  return dateTime.format(new Date(iso));
}
