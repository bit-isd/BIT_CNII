import { Global, Injectable, Logger, Module } from '@nestjs/common';
import nodemailer, { Transporter } from 'nodemailer';
import { env } from './env';

/**
 * Sends email when SMTP_* is configured. Without SMTP (local development), messages are written
 * to the server log so password-reset links can still be followed. In production without SMTP,
 * administrators reset passwords for each other from the Users page instead.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: Transporter | null = null;

  constructor() {
    const e = env();
    if (e.SMTP_HOST) {
      this.transporter = nodemailer.createTransport({
        host: e.SMTP_HOST,
        port: e.SMTP_PORT ?? 587,
        secure: e.SMTP_SECURE,
        auth: e.SMTP_USER ? { user: e.SMTP_USER, pass: e.SMTP_PASSWORD } : undefined,
      });
    }
  }

  get enabled(): boolean {
    return this.transporter !== null;
  }

  async send(to: string, subject: string, text: string): Promise<boolean> {
    if (!this.transporter) {
      if (env().NODE_ENV !== 'production') this.logger.log(`[mail disabled] To: ${to} | ${subject}\n${text}`);
      else this.logger.warn(`SMTP not configured; email "${subject}" was not sent.`);
      return false;
    }
    try {
      await this.transporter.sendMail({ from: env().MAIL_FROM ?? env().SMTP_USER, to, subject, text });
      return true;
    } catch (e) {
      this.logger.error(`Failed to send email: ${(e as Error).message}`);
      return false;
    }
  }
}

@Global()
@Module({ providers: [MailService], exports: [MailService] })
export class MailModule {}
