CREATE TABLE exam_seating_imports (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  provider_id TEXT,
  source TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX exam_seating_imports_account ON exam_seating_imports(account_id, created_at);
CREATE INDEX exam_seating_imports_expiry ON exam_seating_imports(expires_at);
