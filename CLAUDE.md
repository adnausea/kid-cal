# kid-cal

School email → calendar + email reminder daemon.

## Architecture

IMAP (Yahoo/iCloud) → EmailPoller → EmailFilter → EmailParser → ClaudeExtractor → StateManager (SQLite) → CalendarProvider (Google/iCloud CalDAV) + ReminderScheduler → Notifier (email over SMTP)

## Build & Run

```bash
npm run build     # TypeScript compile
npm run dev       # Run with tsx (dev)
npm start         # Run compiled JS
npm test          # Run vitest
```

## Project Structure

- `src/config.ts` - Zod-validated env config
- `src/email/` - IMAP polling, parsing (mailparser + html-to-text), school sender filtering
- `src/extraction/` - Claude API structured output extraction (events + action items)
- `src/calendar/` - Calendar provider abstraction (Google Calendar API + iCloud CalDAV via tsdav)
- `src/reminders/` - Email notifications (nodemailer, `notifier.ts`) + reminder scheduling
- `src/state/` - SQLite (better-sqlite3, WAL mode) state management

## Key Patterns

- ESM modules (`"type": "module"` in package.json, `.js` extensions in imports)
- Snake_case for DB column names and Stored* types (matches better-sqlite3 raw output)
- CamelCase for application-layer types (Extracted*, Parsed*)
- Deterministic iCalUID for idempotent calendar event creation
- Read-only IMAP: emails are never marked as read; dedup via DB `processed_emails` table + in-memory cache for non-school emails
- Orphaned calendar event retry: items with NULL `calendar_event_id` are retried each poll cycle
- Exponential backoff retry (1s, 4s, 16s) for external services
- Email alert once at 8 consecutive IMAP failures

## Daemon (launchd)

```bash
# Install
cp com.kid-cal.plist ~/Library/LaunchAgents/
launchctl load ~/Library/LaunchAgents/com.kid-cal.plist

# Start/stop/restart
launchctl start com.kid-cal
launchctl stop com.kid-cal
launchctl stop com.kid-cal && launchctl start com.kid-cal

# Check status (PID, exit code, label)
launchctl list | grep kid-cal

# Uninstall
launchctl unload ~/Library/LaunchAgents/com.kid-cal.plist

# Rebuild and restart after code changes
npm run build && launchctl stop com.kid-cal && launchctl start com.kid-cal

# Logs
tail -f kid-cal.log           # stdout
tail -f kid-cal-error.log     # stderr

# Inspect database
sqlite3 kid-cal.db ".headers on" ".mode column" "SELECT * FROM action_items;"
sqlite3 kid-cal.db "SELECT * FROM processed_emails;"
sqlite3 kid-cal.db "SELECT * FROM events;"
sqlite3 kid-cal.db "SELECT * FROM sent_reminders;"
```

## Testing

Tests use vitest. Test files mirror src/ structure in tests/.
