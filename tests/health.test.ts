import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../src/config.js', () => ({
  getConfig: () => ({
    EMAIL_PROVIDER: 'yahoo',
    IMAP_USER: 'user@yahoo.com',
    CALENDAR_PROVIDER: 'google',
    LOG_LEVEL: 'error',
  }),
}));
vi.mock('../src/logger.js', () => ({
  getLogger: () => ({
    info: () => {},
    debug: () => {},
    warn: () => {},
    error: () => {},
  }),
}));

import {
  HealthTracker,
  getHealthTracker,
  resetHealthTracker,
} from '../src/health.js';

describe('HealthTracker', () => {
  it('initializes with zero state', () => {
    const tracker = new HealthTracker(new Date('2025-01-01T00:00:00Z'));
    const stats = tracker.getStats();

    expect(stats.startedAt).toEqual(new Date('2025-01-01T00:00:00Z'));
    expect(stats.lastPollAt).toBeNull();
    expect(stats.lastSuccessfulPollAt).toBeNull();
    expect(stats.lastExtractionAt).toBeNull();
    expect(stats.totalPolls).toBe(0);
    expect(stats.totalExtractions).toBe(0);
    expect(stats.consecutiveImapFailures).toBe(0);
    expect(stats.imapConnected).toBe(false);
  });

  it('records poll start and increments total polls', () => {
    const tracker = new HealthTracker();
    tracker.recordPollStart();
    tracker.recordPollStart();
    tracker.recordPollStart();

    const stats = tracker.getStats();
    expect(stats.totalPolls).toBe(3);
    expect(stats.lastPollAt).not.toBeNull();
  });

  it('recordPollSuccess sets lastSuccessfulPollAt and resets failures', () => {
    const tracker = new HealthTracker();
    tracker.recordPollFailure();
    tracker.recordPollFailure();
    expect(tracker.getConsecutiveImapFailures()).toBe(2);

    tracker.recordPollSuccess();
    const stats = tracker.getStats();
    expect(stats.lastSuccessfulPollAt).not.toBeNull();
    expect(stats.consecutiveImapFailures).toBe(0);
  });

  it('recordPollFailure increments consecutive failures', () => {
    const tracker = new HealthTracker();
    tracker.recordPollFailure();
    expect(tracker.getConsecutiveImapFailures()).toBe(1);
    tracker.recordPollFailure();
    expect(tracker.getConsecutiveImapFailures()).toBe(2);
    tracker.recordPollFailure();
    expect(tracker.getConsecutiveImapFailures()).toBe(3);
  });

  it('recordExtraction increments total and sets lastExtractionAt', () => {
    const tracker = new HealthTracker();
    tracker.recordExtraction();
    tracker.recordExtraction();

    const stats = tracker.getStats();
    expect(stats.totalExtractions).toBe(2);
    expect(stats.lastExtractionAt).not.toBeNull();
  });

  it('setImapConnected updates connection state', () => {
    const tracker = new HealthTracker();
    expect(tracker.getStats().imapConnected).toBe(false);

    tracker.setImapConnected(true);
    expect(tracker.getStats().imapConnected).toBe(true);

    tracker.setImapConnected(false);
    expect(tracker.getStats().imapConnected).toBe(false);
  });

  it('uptimeMs increases over time', () => {
    const start = new Date(Date.now() - 60000); // 1 minute ago
    const tracker = new HealthTracker(start);

    const stats = tracker.getStats();
    expect(stats.uptimeMs).toBeGreaterThanOrEqual(59000);
    expect(stats.uptimeMs).toBeLessThan(120000);
  });

  it('poll success resets failures accumulated from multiple failures', () => {
    const tracker = new HealthTracker();
    for (let i = 0; i < 10; i++) {
      tracker.recordPollFailure();
    }
    expect(tracker.getConsecutiveImapFailures()).toBe(10);

    tracker.recordPollSuccess();
    expect(tracker.getConsecutiveImapFailures()).toBe(0);
    expect(tracker.getStats().consecutiveImapFailures).toBe(0);
  });

  it('interleaved success and failure tracking', () => {
    const tracker = new HealthTracker();

    tracker.recordPollStart();
    tracker.recordPollSuccess();
    expect(tracker.getConsecutiveImapFailures()).toBe(0);

    tracker.recordPollStart();
    tracker.recordPollFailure();
    expect(tracker.getConsecutiveImapFailures()).toBe(1);

    tracker.recordPollStart();
    tracker.recordPollFailure();
    expect(tracker.getConsecutiveImapFailures()).toBe(2);

    tracker.recordPollStart();
    tracker.recordPollSuccess();
    expect(tracker.getConsecutiveImapFailures()).toBe(0);

    expect(tracker.getStats().totalPolls).toBe(4);
  });
});

describe('getHealthTracker / resetHealthTracker', () => {
  beforeEach(() => {
    resetHealthTracker();
  });

  it('returns a singleton', () => {
    const a = getHealthTracker();
    const b = getHealthTracker();
    expect(a).toBe(b);
  });

  it('resetHealthTracker clears the singleton', () => {
    const a = getHealthTracker();
    resetHealthTracker();
    const b = getHealthTracker();
    expect(a).not.toBe(b);
  });

  it('new tracker after reset has clean state', () => {
    const first = getHealthTracker();
    first.recordPollStart();
    first.recordPollFailure();
    first.recordExtraction();

    resetHealthTracker();
    const second = getHealthTracker();
    const stats = second.getStats();

    expect(stats.totalPolls).toBe(0);
    expect(stats.totalExtractions).toBe(0);
    expect(stats.consecutiveImapFailures).toBe(0);
  });
});
