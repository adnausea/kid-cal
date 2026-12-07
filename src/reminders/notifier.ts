import nodemailer, { type Transporter } from 'nodemailer';
import { getConfig } from '../config.js';
import { getLogger } from '../logger.js';

const logger = getLogger();

const MAX_SUBJECT_LENGTH = 120;

let _transporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (!_transporter) {
    const config = getConfig();
    _transporter = nodemailer.createTransport({
      host: config.SMTP_HOST,
      port: config.SMTP_PORT,
      secure: config.SMTP_SECURE, // true = implicit TLS (465); false = STARTTLS, which is then required
      requireTLS: !config.SMTP_SECURE,
      auth: { user: config.SMTP_USER, pass: config.SMTP_PASSWORD },
      // Keep a dead SMTP server from stalling the poll loop
      connectionTimeout: 15_000,
      greetingTimeout: 15_000,
      socketTimeout: 30_000,
    });
  }
  return _transporter;
}

/** Drop the cached SMTP transport (used in tests). */
export function resetTransporter(): void {
  _transporter = null;
}

/**
 * Split a notification into mail subject (first non-empty line) and body (the rest).
 * Line breaks inside the subject are impossible by construction; long subjects are cut.
 */
export function toMail(body: string): { subject: string; text: string } {
  const lines = body.replace(/\r\n?/g, '\n').split('\n');
  const firstIdx = lines.findIndex((l) => l.trim().length > 0);

  if (firstIdx === -1) {
    return { subject: 'kid-cal notification', text: '' };
  }

  let subject = lines[firstIdx]!.trim();
  if (subject.length > MAX_SUBJECT_LENGTH) {
    subject = subject.slice(0, MAX_SUBJECT_LENGTH - 1).trimEnd() + '…';
  }

  const text = lines
    .slice(firstIdx + 1)
    .map((l) => l.trimEnd())
    .filter((l) => l.length > 0)
    .join('\n\n');

  return { subject, text };
}

/**
 * Send a notification as an email to NOTIFY_EMAIL_TO.
 * Returns the SMTP message ID. Throws on failure so the caller can retry later.
 */
export async function sendNotification(body: string): Promise<string | null> {
  const config = getConfig();
  const { subject, text } = toMail(body);

  try {
    const info = await getTransporter().sendMail({
      from: `kid-cal <${config.NOTIFY_EMAIL_FROM}>`,
      to: config.NOTIFY_EMAIL_TO,
      subject,
      text: text || subject,
    });

    if (info.rejected && info.rejected.length > 0) {
      throw new Error(`SMTP rejected recipient(s): ${info.rejected.map(String).join(', ')}`);
    }

    const messageId = info.messageId ?? null;
    logger.info({ messageId, bodyLength: body.length }, 'Email notification sent');
    return messageId;
  } catch (error) {
    logger.error({ error, bodyLength: body.length }, 'Failed to send email notification');
    throw error;
  }
}
