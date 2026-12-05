/** Where Mailpit (the compose service that catches every email) listens. */
export const MAILPIT_URL = process.env['MAILPIT_URL'] ?? 'http://localhost:8025';

interface MailSummary {
  ID: string;
  Subject: string;
  Created: string;
}

/** One email as Mailpit stores it: the subject and the plain text and HTML bodies. */
export interface MailMessage extends MailSummary {
  Text: string;
  HTML: string;
}

interface WaitOptions {
  /** The recipient address. */
  to: string;
  /** What the subject must match. */
  subject: RegExp;
  /** Messages that were there before the action under test (see `knownIds`); they never match. */
  ignore?: ReadonlySet<string>;
  timeoutMs?: number;
}

/**
 * A read only client of Mailpit's HTTP API. The journeys never send or delete mail: they read the
 * inbox the way a person would, to take the login link or to see an email arrive. The inbox is
 * shared with `pnpm dev` and with earlier runs, so every wait names the recipient and a subject, and
 * a login wait also ignores the messages that existed before the link was requested.
 */
export class Mailpit {
  constructor(private readonly baseUrl: string = MAILPIT_URL) {}

  private async get<T>(path: string): Promise<T> {
    const response = await fetch(`${this.baseUrl}${path}`);
    if (!response.ok) throw new Error(`Mailpit answered ${response.status} for ${path}.`);
    return (await response.json()) as T;
  }

  private async search(to: string): Promise<MailSummary[]> {
    const query = encodeURIComponent(`to:${to}`);
    const found = await this.get<{ messages: MailSummary[] | null }>(
      `/api/v1/search?query=${query}&limit=100`,
    );
    return found.messages ?? [];
  }

  /** The IDs of every message to `to` right now, to pass as `ignore` before triggering a new email. */
  async knownIds(to: string): Promise<Set<string>> {
    return new Set((await this.search(to)).map((message) => message.ID));
  }

  /** Waits for a message to `to` whose subject matches, and returns it with its body. */
  async waitFor({ to, subject, ignore, timeoutMs = 30_000 }: WaitOptions): Promise<MailMessage> {
    const deadline = Date.now() + timeoutMs;
    let seen: string[] = [];
    while (Date.now() < deadline) {
      const messages = await this.search(to);
      seen = messages.slice(0, 5).map((message) => message.Subject);
      const match = messages.find(
        (message) => subject.test(message.Subject) && !ignore?.has(message.ID),
      );
      if (match) return await this.get<MailMessage>(`/api/v1/message/${match.ID}`);
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    throw new Error(
      `No email to ${to} with a subject matching ${String(subject)} arrived in ${timeoutMs} ms. Newest subjects: ${seen.join(' | ') || 'none'}.`,
    );
  }
}

/** The one time link inside a login email. */
export function loginLinkOf(message: MailMessage): string {
  const found = /https?:\/\/[^\s"'<>)]*token=[^\s"'<>)]+/.exec(`${message.Text}\n${message.HTML}`);
  if (!found) throw new Error(`The email "${message.Subject}" holds no login link.`);
  return found[0].replaceAll('&amp;', '&');
}
