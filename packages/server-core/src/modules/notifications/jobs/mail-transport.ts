import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { WorkerConfig } from '../../../infrastructure/config';

/** One email ready to hand to SMTP. */
export interface OutgoingEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** The outbox row ID, sent as a header so a message in Mailpit can be traced to its row. */
  outboxId: string;
}

/** The only code that talks to SMTP. Only the worker's email processor uses it. */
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
