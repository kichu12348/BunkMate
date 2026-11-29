CREATE TABLE exam_seating_publications (
  exam_date TEXT NOT NULL,
  session TEXT NOT NULL CHECK (session IN ('FN', 'AN')),
  starts_at TEXT NOT NULL,
  title TEXT NOT NULL,
  revision TEXT NOT NULL,
  published_at INTEGER NOT NULL,
  student_count INTEGER NOT NULL,
  PRIMARY KEY (exam_date, session)
);

CREATE TABLE exam_seating_assignments (
  exam_date TEXT NOT NULL,
  session TEXT NOT NULL,
  registration_id TEXT NOT NULL,
  assignment TEXT NOT NULL,
  PRIMARY KEY (exam_date, session, registration_id),
  FOREIGN KEY (exam_date, session) REFERENCES exam_seating_publications(exam_date, session) ON DELETE CASCADE
);

CREATE TABLE exam_seating_lookup_limits (
  account_id TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  hits INTEGER NOT NULL
);
