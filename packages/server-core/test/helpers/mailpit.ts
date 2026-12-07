import { waitFor } from './app';

/** One message as returned by the Mailpit API (only the fields tests read). */
export interface MailpitMessage {
  ID: string;
  Subject: string;
  To: { Address: string }[];
  Snippet: string;
}

/** One message with its parts and its `Reply-To` addresses. */
export interface MailpitFullMessage {
  HTML: string;
  Text: string;
  Subject: string;
  ReplyTo: { Address: string }[];
}

/** A small client for the Mailpit HTTP API, to check what really arrived. */
export class MailpitClient {
  constructor(private readonly baseUrl: string) {}

  async messagesTo(address: string): Promise<MailpitMessage[]> {
    const response = await fetch(
      `${this.baseUrl}/api/v1/search?query=${encodeURIComponent(`to:${address}`)}`,
    );
    const body = (await response.json()) as { messages?: MailpitMessage[] };
    return body.messages ?? [];
  }

  /** The full message, with its HTML and text parts. */
  async message(id: string): Promise<MailpitFullMessage> {
    const response = await fetch(`${this.baseUrl}/api/v1/message/${id}`);
    return (await response.json()) as MailpitFullMessage;
  }

  /** Waits until at least `count` messages for the address have arrived. */
  async waitForMessages(address: string, count = 1, timeoutMs = 20_000): Promise<MailpitMessage[]> {
    return waitFor(
      async () => {
        const messages = await this.messagesTo(address);
        return messages.length >= count ? messages : undefined;
      },
      { timeoutMs, intervalMs: 200, what: `${count} message(s) to ${address}` },
    );
  }
}
