CREATE TABLE IF NOT EXISTS member_accounts (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
  salt TEXT NOT NULL, password_hash TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS member_sessions (
  token_hash TEXT PRIMARY KEY, account_id TEXT NOT NULL, expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS member_sessions_account ON member_sessions (account_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS member_passkeys (
  id TEXT PRIMARY KEY, account_id TEXT NOT NULL, public_key TEXT NOT NULL,
  counter INTEGER NOT NULL, transports TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS member_passkeys_account ON member_passkeys (account_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS member_challenges (
  id TEXT PRIMARY KEY, account_id TEXT NOT NULL, challenge TEXT NOT NULL,
  purpose TEXT NOT NULL, expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS auth_attempts (
  scope TEXT PRIMARY KEY, window INTEGER NOT NULL, count INTEGER NOT NULL
);
