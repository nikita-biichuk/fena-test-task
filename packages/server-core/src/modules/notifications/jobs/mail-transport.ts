import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { WorkerConfig } from '../../../infrastructure/config';

interface OutgoingEmail {
  to: string;
  /** A reply goes to support, not to the no reply sender. */
  replyTo: string;
  subject: string;
  html: string;
  text: string;
  /** Sent as a header so a message in Mailpit can be traced to its row. */
  outboxId: string;
}

/** The only code that talks to SMTP. */
@Injectable()
export class MailTransport implements OnModuleDestroy {
  private readonly transporter: Transporter;

  constructor(private readonly config: WorkerConfig) {
    this.transporter = createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: false,
      // Short timeouts so a dead SMTP server fails the attempt instead of hanging the worker.
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 15_000,
    });
  }

  async send(email: OutgoingEmail): Promise<void> {
    await this.transporter.sendMail({
      from: this.config.smtp.from,
      to: email.to,
      replyTo: email.replyTo,
      subject: email.subject,
      html: email.html,
      text: email.text,
      headers: { 'X-Outbox-Id': email.outboxId },
    });
  }

  onModuleDestroy(): void {
    this.transporter.close();
  }
}
