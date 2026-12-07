import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockConfig = {
  SMTP_HOST: 'smtp.mail.me.com',
  SMTP_PORT: 587,
  SMTP_SECURE: false,
  SMTP_USER: 'parent@icloud.com',
  SMTP_PASSWORD: 'app-pass',
  NOTIFY_EMAIL_FROM: 'parent@icloud.com',
  NOTIFY_EMAIL_TO: 'parent@icloud.com',
  LOG_LEVEL: 'error',
};

vi.mock('../../src/config.js', () => ({
  getConfig: () => mockConfig,
}));
vi.mock('../../src/logger.js', () => ({
  getLogger: () => ({
    info: () => {},
    debug: () => {},
    warn: () => {},
    error: () => {},
  }),
}));

const mockSendMail = vi.fn();
const mockCreateTransport = vi.fn(() => ({ sendMail: mockSendMail }));
vi.mock('nodemailer', () => ({
  default: { createTransport: (...args: unknown[]) => mockCreateTransport(...(args as [])) },
}));

import { sendNotification, toMail, resetTransporter } from '../../src/reminders/notifier.js';

describe('toMail', () => {
  it('uses the first line as subject and the rest as spaced paragraphs', () => {
    const { subject, text } = toMail('🔔 STARTING SOON: Parent conference\nTue, Dec 8 at 3:00 PM\n📍 Room 12\nBring report card');
    expect(subject).toBe('🔔 STARTING SOON: Parent conference');
    expect(text).toBe('Tue, Dec 8 at 3:00 PM\n\n📍 Room 12\n\nBring report card');
  });

  it('skips leading blank lines when choosing the subject', () => {
    const { subject, text } = toMail('\n\n  \n📅 TODAY: Field trip\nAll day');
    expect(subject).toBe('📅 TODAY: Field trip');
    expect(text).toBe('All day');
  });

  it('drops empty lines (e.g. empty description) from the body', () => {
    const { text } = toMail('🔴 DUE TODAY: Permission slip\nMon, Dec 7\n');
    expect(text).toBe('Mon, Dec 7');
  });

  it('normalises CRLF and CR line endings', () => {
    const { subject, text } = toMail('Line one\r\nLine two\rLine three');
    expect(subject).toBe('Line one');
    expect(text).toBe('Line two\n\nLine three');
  });

  it('returns a fallback subject for an empty or whitespace-only message', () => {
    expect(toMail('')).toEqual({ subject: 'kid-cal notification', text: '' });
    expect(toMail('  \n\t\n')).toEqual({ subject: 'kid-cal notification', text: '' });
  });

  it('cuts very long subjects to 120 characters with an ellipsis', () => {
    const { subject } = toMail('x'.repeat(500));
    expect(subject.length).toBe(120);
    expect(subject.endsWith('…')).toBe(true);
  });

  it('keeps a subject of exactly 120 characters unchanged', () => {
    const line = 'y'.repeat(120);
    expect(toMail(line).subject).toBe(line);
  });

  it('trims surrounding whitespace from the subject', () => {
    expect(toMail('   ⚠️ kid-cal: alert   \nbody').subject).toBe('⚠️ kid-cal: alert');
  });
});

describe('sendNotification', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetTransporter();
    mockConfig.SMTP_PORT = 587;
    mockConfig.SMTP_SECURE = false;
  });

  it('sends a plain-text mail and returns the SMTP message ID', async () => {
    mockSendMail.mockResolvedValue({ messageId: '<abc@kid-cal>', rejected: [] });

    const id = await sendNotification('🔔 STARTING SOON: Concert\nTue, Dec 8 at 6:00 PM');

    expect(id).toBe('<abc@kid-cal>');
    expect(mockSendMail).toHaveBeenCalledWith({
      from: 'kid-cal <parent@icloud.com>',
      to: 'parent@icloud.com',
      subject: '🔔 STARTING SOON: Concert',
      text: 'Tue, Dec 8 at 6:00 PM',
    });
  });

  it('uses the subject as body when the message has a single line', async () => {
    mockSendMail.mockResolvedValue({ messageId: '<m1>', rejected: [] });
    await sendNotification('⚠️ kid-cal: 8 consecutive IMAP failures.');
    expect(mockSendMail.mock.calls[0]![0].text).toBe('⚠️ kid-cal: 8 consecutive IMAP failures.');
  });

  it('configures STARTTLS on port 587 with timeouts', async () => {
    mockSendMail.mockResolvedValue({ messageId: '<m>', rejected: [] });
    await sendNotification('x');

    expect(mockCreateTransport).toHaveBeenCalledWith(expect.objectContaining({
      host: 'smtp.mail.me.com',
      port: 587,
      secure: false,
      requireTLS: true,
      auth: { user: 'parent@icloud.com', pass: 'app-pass' },
      connectionTimeout: 15_000,
      greetingTimeout: 15_000,
      socketTimeout: 30_000,
    }));
  });

  it('configures implicit TLS when SMTP_SECURE is true', async () => {
    mockConfig.SMTP_PORT = 465;
    mockConfig.SMTP_SECURE = true;
    mockSendMail.mockResolvedValue({ messageId: '<m>', rejected: [] });
    await sendNotification('x');

    expect(mockCreateTransport).toHaveBeenCalledWith(expect.objectContaining({
      port: 465,
      secure: true,
      requireTLS: false,
    }));
  });

  it('reuses one transport across sends', async () => {
    mockSendMail.mockResolvedValue({ messageId: '<m>', rejected: [] });
    await sendNotification('a');
    await sendNotification('b');
    await sendNotification('c');
    expect(mockCreateTransport).toHaveBeenCalledTimes(1);
    expect(mockSendMail).toHaveBeenCalledTimes(3);
  });

  it('builds a new transport after resetTransporter()', async () => {
    mockSendMail.mockResolvedValue({ messageId: '<m>', rejected: [] });
    await sendNotification('a');
    resetTransporter();
    await sendNotification('b');
    expect(mockCreateTransport).toHaveBeenCalledTimes(2);
  });

  it('rethrows SMTP errors so the scheduler retries next cycle', async () => {
    mockSendMail.mockRejectedValue(new Error('535 Authentication failed'));
    await expect(sendNotification('x')).rejects.toThrow('535 Authentication failed');
  });

  it('throws when the server rejects the recipient', async () => {
    mockSendMail.mockResolvedValue({ messageId: '<m>', rejected: ['parent@icloud.com'] });
    await expect(sendNotification('x')).rejects.toThrow('SMTP rejected recipient(s): parent@icloud.com');
  });

  it('returns null when the transport gives no message ID', async () => {
    mockSendMail.mockResolvedValue({ rejected: [] });
    await expect(sendNotification('x')).resolves.toBeNull();
  });

  it('treats a missing rejected list as success', async () => {
    mockSendMail.mockResolvedValue({ messageId: '<m2>' });
    await expect(sendNotification('x')).resolves.toBe('<m2>');
  });

  it('can send again after a failed attempt', async () => {
    mockSendMail
      .mockRejectedValueOnce(new Error('ETIMEDOUT'))
      .mockResolvedValueOnce({ messageId: '<ok>', rejected: [] });

    await expect(sendNotification('x')).rejects.toThrow('ETIMEDOUT');
    await expect(sendNotification('x')).resolves.toBe('<ok>');
  });
});
