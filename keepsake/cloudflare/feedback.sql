-- Test-site feedback. Lives in the Cloudflare D1 database `keepsake-feedback`,
-- bound to the Pages project as FEEDBACK_DB. Written by functions/api/feedback.js.
CREATE TABLE IF NOT EXISTS feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sent_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  kind TEXT NOT NULL,
  message TEXT NOT NULL,
  name TEXT NOT NULL,
  place TEXT NOT NULL,
  screen TEXT NOT NULL,
  browser TEXT NOT NULL
);
