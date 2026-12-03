CREATE TABLE IF NOT EXISTS policy_vectors (
  version TEXT NOT NULL,
  id INTEGER NOT NULL,
  tier TEXT NOT NULL,
  embedding TEXT NOT NULL,
  PRIMARY KEY (version, id)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS simulated_cases (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
