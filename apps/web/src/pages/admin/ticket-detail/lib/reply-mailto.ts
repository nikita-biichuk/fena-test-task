/** The subject of a reply, so the answer carries the number and the ticket can be found from the mail thread. */
export function replySubject(reference: string, subject: string): string {
  return `Re: [${reference}] ${subject}`;
}

/** A `mailto:` link to the sender; every part is encoded, so any text in a subject or an address is safe. */
export function replyMailto(email: string, reference: string, subject: string): string {
  const address = encodeURIComponent(email).replace('%40', '@');
  return `mailto:${address}?subject=${encodeURIComponent(replySubject(reference, subject))}`;
}
