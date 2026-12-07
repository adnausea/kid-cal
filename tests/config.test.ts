import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// We need to test getConfig fresh each time, so we use dynamic import with resetModules
describe('getConfig', () => {
  const googleEnv = {
    IMAP_USER: 'user@yahoo.com',
    IMAP_PASSWORD: 'password',
    SCHOOL_SENDER_DOMAINS: 'school.org,district.edu',
    ANTHROPIC_API_KEY: 'sk-test',
    CALENDAR_PROVIDER: 'google',
    GOOGLE_SERVICE_ACCOUNT_EMAIL: 'test@project.iam.gserviceaccount.com',
    GOOGLE_PRIVATE_KEY: '-----BEGIN RSA PRIVATE KEY-----\\nfake\\n-----END RSA PRIVATE KEY-----',
    GOOGLE_CALENDAR_ID: 'cal-id',
  };

  const icloudEnv = {
    EMAIL_PROVIDER: 'icloud',
    IMAP_USER: 'user@icloud.com',
    IMAP_PASSWORD: 'app-specific-password',
    SCHOOL_SENDER_DOMAINS: 'school.org',
    ANTHROPIC_API_KEY: 'sk-test',
    CALENDAR_PROVIDER: 'icloud',
    ICLOUD_USERNAME: 'user@icloud.com',
    ICLOUD_APP_PASSWORD: 'icloud-app-pass',
  };

  beforeEach(() => {
    vi.resetModules();
    // Mock dotenv/config to prevent actual .env loading
    vi.mock('dotenv/config', () => ({}));
  });

  it('parses valid Google provider env successfully', async () => {
    const originalEnv = { ...process.env };
    Object.assign(process.env, googleEnv);

    try {
      const { getConfig } = await import('../src/config.js');
      const config = getConfig();

      expect(config.IMAP_USER).toBe('user@yahoo.com');
      expect(config.IMAP_HOST).toBe('imap.mail.yahoo.com');
      expect(config.IMAP_PORT).toBe(993);
      expect(config.CALENDAR_PROVIDER).toBe('google');
      expect(config.SCHOOL_SENDER_DOMAINS).toEqual(['school.org', 'district.edu']);
      expect(config.POLL_INTERVAL_MINUTES).toBe(5);
      expect(config.LOG_LEVEL).toBe('info');
    } finally {
      process.env = originalEnv;
    }
  });

  it('parses valid iCloud provider env successfully', async () => {
    const originalEnv = { ...process.env };
    Object.assign(process.env, icloudEnv);

    try {
      const { getConfig } = await import('../src/config.js');
      const config = getConfig();

      expect(config.EMAIL_PROVIDER).toBe('icloud');
      expect(config.IMAP_HOST).toBe('imap.mail.me.com');
      expect(config.IMAP_PORT).toBe(993);
      expect(config.CALENDAR_PROVIDER).toBe('icloud');
      expect(config.ICLOUD_USERNAME).toBe('user@icloud.com');
      expect(config.ICLOUD_APP_PASSWORD).toBe('icloud-app-pass');
    } finally {
      process.env = originalEnv;
    }
  });

  it('defaults EMAIL_PROVIDER to yahoo with correct IMAP defaults', async () => {
    const originalEnv = { ...process.env };
    Object.assign(process.env, googleEnv);
    delete process.env.EMAIL_PROVIDER;

    try {
      const { getConfig } = await import('../src/config.js');
      const config = getConfig();

      expect(config.EMAIL_PROVIDER).toBe('yahoo');
      expect(config.IMAP_HOST).toBe('imap.mail.yahoo.com');
      expect(config.IMAP_PORT).toBe(993);
    } finally {
      process.env = originalEnv;
    }
  });

  it('allows explicit IMAP_HOST override even with EMAIL_PROVIDER set', async () => {
    const originalEnv = { ...process.env };
    Object.assign(process.env, icloudEnv, {
      IMAP_HOST: 'custom.imap.server.com',
      IMAP_PORT: '995',
    });

    try {
      const { getConfig } = await import('../src/config.js');
      const config = getConfig();

      expect(config.IMAP_HOST).toBe('custom.imap.server.com');
      expect(config.IMAP_PORT).toBe(995);
    } finally {
      process.env = originalEnv;
    }
  });

  it('exits process on missing required fields', async () => {
    const originalEnv = { ...process.env };
    for (const key of Object.keys(googleEnv)) {
      delete process.env[key];
    }

    const mockExit = vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('process.exit called');
    });
    const mockConsoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      const { getConfig } = await import('../src/config.js');
      expect(() => getConfig()).toThrow('process.exit called');
      expect(mockExit).toHaveBeenCalledWith(1);
    } finally {
      mockExit.mockRestore();
      mockConsoleError.mockRestore();
      process.env = originalEnv;
    }
  });

  it('rejects icloud calendar provider without ICLOUD_USERNAME', async () => {
    const originalEnv = { ...process.env };
    Object.assign(process.env, {
      ...icloudEnv,
      ICLOUD_USERNAME: undefined,
    });
    delete process.env.ICLOUD_USERNAME;

    const mockExit = vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('process.exit called');
    });
    const mockConsoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      const { getConfig } = await import('../src/config.js');
      expect(() => getConfig()).toThrow('process.exit called');
    } finally {
      mockExit.mockRestore();
      mockConsoleError.mockRestore();
      process.env = originalEnv;
    }
  });

  it('rejects icloud calendar provider without ICLOUD_APP_PASSWORD', async () => {
    const originalEnv = { ...process.env };
    Object.assign(process.env, {
      ...icloudEnv,
      ICLOUD_APP_PASSWORD: undefined,
    });
    delete process.env.ICLOUD_APP_PASSWORD;

    const mockExit = vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('process.exit called');
    });
    const mockConsoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      const { getConfig } = await import('../src/config.js');
      expect(() => getConfig()).toThrow('process.exit called');
    } finally {
      mockExit.mockRestore();
      mockConsoleError.mockRestore();
      process.env = originalEnv;
    }
  });

  it('rejects google calendar provider without GOOGLE_SERVICE_ACCOUNT_EMAIL', async () => {
    const originalEnv = { ...process.env };
    Object.assign(process.env, {
      ...googleEnv,
      GOOGLE_SERVICE_ACCOUNT_EMAIL: undefined,
    });
    delete process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;

    const mockExit = vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('process.exit called');
    });
    const mockConsoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      const { getConfig } = await import('../src/config.js');
      expect(() => getConfig()).toThrow('process.exit called');
    } finally {
      mockExit.mockRestore();
      mockConsoleError.mockRestore();
      process.env = originalEnv;
    }
  });

  it('applies defaults correctly', async () => {
    const originalEnv = { ...process.env };
    Object.assign(process.env, googleEnv);

    try {
      const { getConfig } = await import('../src/config.js');
      const config = getConfig();

      expect(config.TIMEZONE).toBe('America/New_York');
      expect(config.MORNING_REMINDER_HOUR).toBe(7);
      expect(config.DB_PATH).toBe('./kid-cal.db');
      expect(config.CLAUDE_MODEL).toBe('claude-sonnet-4-5-20250929');
      expect(config.SCHOOL_SENDER_ADDRESSES).toEqual([]);
      expect(config.REMINDER_CHECK_INTERVAL_MINUTES).toBe(15);
    } finally {
      process.env = originalEnv;
    }
  });
});

describe('getConfig — email notifications', () => {
  const NOTIFY_KEYS = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_SECURE', 'SMTP_USER', 'SMTP_PASSWORD', 'NOTIFY_EMAIL_FROM', 'NOTIFY_EMAIL_TO', 'EMAIL_PROVIDER'];

  const baseEnv = {
    IMAP_USER: 'parent@icloud.com',
    IMAP_PASSWORD: 'imap-app-pass',
    SCHOOL_SENDER_DOMAINS: 'school.org',
    ANTHROPIC_API_KEY: 'sk-test',
    CALENDAR_PROVIDER: 'icloud',
    ICLOUD_USERNAME: 'parent@icloud.com',
    ICLOUD_APP_PASSWORD: 'icloud-app-pass',
  };

  let originalEnv: NodeJS.ProcessEnv;

  beforeEach(() => {
    vi.resetModules();
    vi.mock('dotenv/config', () => ({}));
    originalEnv = { ...process.env };
    for (const k of NOTIFY_KEYS) delete process.env[k];
  });

  async function load(env: Record<string, string>) {
    Object.assign(process.env, baseEnv, env);
    const { getConfig } = await import('../src/config.js');
    return getConfig();
  }

  async function expectExit(env: Record<string, string>, pathFragment: string) {
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => { throw new Error('exit'); });
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await expect(load(env)).rejects.toThrow('exit');
      expect(exitSpy).toHaveBeenCalledWith(1);
      expect(errSpy.mock.calls.map((c) => String(c[0])).join('\n')).toContain(pathFragment);
    } finally {
      exitSpy.mockRestore();
      errSpy.mockRestore();
    }
  }

  afterEach(() => {
    process.env = originalEnv;
  });

  it('does not require any Telegram variable', async () => {
    const config = await load({ EMAIL_PROVIDER: 'icloud' });
    expect(config).not.toHaveProperty('TELEGRAM_BOT_TOKEN');
    expect(config).not.toHaveProperty('TELEGRAM_CHAT_ID');
  });

  it('defaults SMTP to iCloud submission (587) and the IMAP account', async () => {
    const config = await load({ EMAIL_PROVIDER: 'icloud' });
    expect(config.SMTP_HOST).toBe('smtp.mail.me.com');
    expect(config.SMTP_PORT).toBe(587);
    expect(config.SMTP_SECURE).toBe(false);
    expect(config.SMTP_USER).toBe('parent@icloud.com');
    expect(config.SMTP_PASSWORD).toBe('imap-app-pass');
    expect(config.NOTIFY_EMAIL_FROM).toBe('parent@icloud.com');
    expect(config.NOTIFY_EMAIL_TO).toBe('parent@icloud.com');
  });

  it('defaults SMTP to Yahoo implicit TLS (465)', async () => {
    const config = await load({ EMAIL_PROVIDER: 'yahoo', IMAP_USER: 'parent@yahoo.com' });
    expect(config.SMTP_HOST).toBe('smtp.mail.yahoo.com');
    expect(config.SMTP_PORT).toBe(465);
    expect(config.SMTP_SECURE).toBe(true);
    expect(config.NOTIFY_EMAIL_TO).toBe('parent@yahoo.com');
  });

  it('lets SMTP_SECURE force implicit TLS on a non-465 port', async () => {
    const config = await load({ EMAIL_PROVIDER: 'icloud', SMTP_PORT: '2465', SMTP_SECURE: 'true' });
    expect(config.SMTP_PORT).toBe(2465);
    expect(config.SMTP_SECURE).toBe(true);
  });

  it('lets SMTP_SECURE=false force STARTTLS on port 465', async () => {
    const config = await load({ EMAIL_PROVIDER: 'yahoo', IMAP_USER: 'p@yahoo.com', SMTP_SECURE: 'false' });
    expect(config.SMTP_PORT).toBe(465);
    expect(config.SMTP_SECURE).toBe(false);
  });

  it('treats an empty SMTP_PORT as unset instead of port 0', async () => {
    const config = await load({ EMAIL_PROVIDER: 'icloud', SMTP_PORT: '' });
    expect(config.SMTP_PORT).toBe(587);
    expect(config.SMTP_SECURE).toBe(false);
  });

  it('exits on an invalid SMTP_SECURE value', async () => {
    await expectExit({ EMAIL_PROVIDER: 'icloud', SMTP_SECURE: 'yes' }, 'SMTP_SECURE');
  });

  it('honours explicit SMTP and recipient overrides', async () => {
    const config = await load({
      EMAIL_PROVIDER: 'icloud',
      SMTP_HOST: 'smtp.example.com',
      SMTP_PORT: '2525',
      SMTP_USER: 'sender@example.com',
      SMTP_PASSWORD: 'smtp-pass',
      NOTIFY_EMAIL_TO: 'phone@example.org',
    });
    expect(config.SMTP_HOST).toBe('smtp.example.com');
    expect(config.SMTP_PORT).toBe(2525);
    expect(config.SMTP_USER).toBe('sender@example.com');
    expect(config.SMTP_PASSWORD).toBe('smtp-pass');
    expect(config.NOTIFY_EMAIL_FROM).toBe('sender@example.com');
    expect(config.NOTIFY_EMAIL_TO).toBe('phone@example.org');
  });

  it('uses NOTIFY_EMAIL_FROM as recipient when only FROM is set', async () => {
    const config = await load({ EMAIL_PROVIDER: 'icloud', IMAP_USER: 'parent', NOTIFY_EMAIL_FROM: 'parent@icloud.com' });
    expect(config.SMTP_USER).toBe('parent');
    expect(config.NOTIFY_EMAIL_FROM).toBe('parent@icloud.com');
    expect(config.NOTIFY_EMAIL_TO).toBe('parent@icloud.com');
  });

  it('treats empty strings as unset (docker env_file style)', async () => {
    const config = await load({ EMAIL_PROVIDER: 'icloud', SMTP_HOST: '', SMTP_SECURE: '', SMTP_USER: '', SMTP_PASSWORD: '', NOTIFY_EMAIL_TO: '' });
    expect(config.SMTP_HOST).toBe('smtp.mail.me.com');
    expect(config.SMTP_USER).toBe('parent@icloud.com');
    expect(config.SMTP_PASSWORD).toBe('imap-app-pass');
    expect(config.NOTIFY_EMAIL_TO).toBe('parent@icloud.com');
  });

  it('exits when IMAP_USER is a bare username and no sender address is set', async () => {
    await expectExit({ EMAIL_PROVIDER: 'icloud', IMAP_USER: 'parent' }, 'NOTIFY_EMAIL_FROM');
  });

  it('exits when NOTIFY_EMAIL_TO is not an email address', async () => {
    await expectExit({ EMAIL_PROVIDER: 'icloud', NOTIFY_EMAIL_TO: 'not-an-address' }, 'NOTIFY_EMAIL_TO');
  });

  it('exits when NOTIFY_EMAIL_TO contains spaces', async () => {
    await expectExit({ EMAIL_PROVIDER: 'icloud', NOTIFY_EMAIL_TO: 'a b@example.com' }, 'NOTIFY_EMAIL_TO');
  });
});
