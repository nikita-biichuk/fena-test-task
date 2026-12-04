/** One message as returned by the Mailpit API (only the fields tests read). */
export interface MailpitMessage {
  ID: string;
  Subject: string;
  To: { Address: string }[];
  Snippet: string;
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
  async message(id: string): Promise<{ HTML: string; Text: string; Subject: string }> {
    const response = await fetch(`${this.baseUrl}/api/v1/message/${id}`);
    return (await response.json()) as { HTML: string; Text: string; Subject: string };
  }

  /** Waits until at least `count` messages for the address have arrived. */
  async waitForMessages(address: string, count = 1, timeoutMs = 20_000): Promise<MailpitMessage[]> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const messages = await this.messagesTo(address);
      if (messages.length >= count) return messages;
      if (Date.now() > deadline) {
        throw new Error(
          `Timed out waiting for ${count} message(s) to ${address}, found ${messages.length}`,
        );
      }
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }
}
