export interface HealthStats {
  startedAt: Date;
  uptimeMs: number;
  lastPollAt: Date | null;
  lastSuccessfulPollAt: Date | null;
  lastExtractionAt: Date | null;
  totalPolls: number;
  totalExtractions: number;
  consecutiveImapFailures: number;
  imapConnected: boolean;
}

export interface DbStats {
  totalEvents: number;
  totalActionItems: number;
  totalProcessedEmails: number;
  failedEmails: number;
  orphanedEvents: number;
  orphanedActionItems: number;
  upcomingEvents: number;
  upcomingActionItems: number;
}

let _tracker: HealthTracker | null = null;

export class HealthTracker {
  private startedAt: Date;
  private lastPollAt: Date | null = null;
  private lastSuccessfulPollAt: Date | null = null;
  private lastExtractionAt: Date | null = null;
  private totalPolls = 0;
  private totalExtractions = 0;
  private consecutiveImapFailures = 0;
  private imapConnected = false;

  constructor(startedAt: Date = new Date()) {
    this.startedAt = startedAt;
  }

  recordPollStart(): void {
    this.lastPollAt = new Date();
    this.totalPolls++;
  }

  recordPollSuccess(): void {
    this.lastSuccessfulPollAt = new Date();
    this.consecutiveImapFailures = 0;
  }

  recordPollFailure(): void {
    this.consecutiveImapFailures++;
  }

  recordExtraction(): void {
    this.lastExtractionAt = new Date();
    this.totalExtractions++;
  }

  setImapConnected(connected: boolean): void {
    this.imapConnected = connected;
  }

  getConsecutiveImapFailures(): number {
    return this.consecutiveImapFailures;
  }

  getStats(): HealthStats {
    const now = new Date();
    return {
      startedAt: this.startedAt,
      uptimeMs: now.getTime() - this.startedAt.getTime(),
      lastPollAt: this.lastPollAt,
      lastSuccessfulPollAt: this.lastSuccessfulPollAt,
      lastExtractionAt: this.lastExtractionAt,
      totalPolls: this.totalPolls,
      totalExtractions: this.totalExtractions,
      consecutiveImapFailures: this.consecutiveImapFailures,
      imapConnected: this.imapConnected,
    };
  }
}

export function getHealthTracker(): HealthTracker {
  if (!_tracker) {
    _tracker = new HealthTracker();
  }
  return _tracker;
}

export function resetHealthTracker(): void {
  _tracker = null;
}
