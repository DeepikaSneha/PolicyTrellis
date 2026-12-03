CREATE TABLE IF NOT EXISTS member_contact_details (
  account_id TEXT PRIMARY KEY REFERENCES member_accounts(id) ON DELETE CASCADE,
  details TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
