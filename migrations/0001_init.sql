-- SZS backend schema — D1 (SQLite)
-- Privacy: form payloads may contain child data → access-controlled, never public.
-- Personal phone numbers (admins table) are secrets-adjacent: never exposed via public API.

CREATE TABLE IF NOT EXISTS site_config (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS alerts (
  id         TEXT PRIMARY KEY,
  severity   TEXT NOT NULL CHECK (severity IN ('info','reminder','urgent')),
  message    TEXT NOT NULL,
  active     INTEGER NOT NULL DEFAULT 1,
  expires_at TEXT,                          -- ISO8601 UTC; NULL = no expiry
  created_by TEXT,                          -- masked actor id (phone hash / email)
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_alerts_active ON alerts(active, created_at DESC);

CREATE TABLE IF NOT EXISTS news_items (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  slug         TEXT UNIQUE,
  title        TEXT NOT NULL,
  body         TEXT NOT NULL,
  category     TEXT NOT NULL DEFAULT 'news' CHECK (category IN ('news','event','announcement')),
  image_key    TEXT,                        -- R2 key (EXIF-stripped) or NULL
  image_alt    TEXT,
  published    INTEGER NOT NULL DEFAULT 0,
  published_at TEXT,
  created_by   TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  undone     INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_news_published ON news_items(published, published_at DESC);

CREATE TABLE IF NOT EXISTS events (
  id          TEXT PRIMARY KEY,
  term        INTEGER,
  title       TEXT NOT NULL,
  start       TEXT NOT NULL,                -- yyyy-mm-dd
  end         TEXT NOT NULL,
  type        TEXT NOT NULL DEFAULT 'event',
  time        TEXT,
  verify      INTEGER NOT NULL DEFAULT 0,
  verify_note TEXT,
  source      TEXT NOT NULL DEFAULT 'calendar',  -- calendar | google | admin
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS policies (
  slug         TEXT PRIMARY KEY,
  title        TEXT NOT NULL,
  category     TEXT,
  pdf_key      TEXT,                        -- R2 key of verified PDF
  last_reviewed TEXT,
  status       TEXT NOT NULL DEFAULT 'pending',  -- pending | published
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Human-in-the-loop drafts: NOTHING publishes before PUBLISH (audit/UX requirement).
CREATE TABLE IF NOT EXISTS drafts (
  id         TEXT PRIMARY KEY,
  kind       TEXT NOT NULL,                 -- alert | news | policy | admissions | clear-alert
  sender     TEXT NOT NULL,                 -- masked actor id
  payload    TEXT NOT NULL,                 -- JSON
  status     TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','published','cancelled','expired')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_drafts_sender ON drafts(sender, status, created_at DESC);

CREATE TABLE IF NOT EXISTS form_submissions (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  kind       TEXT NOT NULL,                 -- contact | application
  reference  TEXT NOT NULL UNIQUE,
  payload    TEXT NOT NULL,                 -- JSON (child data — restricted access)
  ip_hash    TEXT,                          -- hashed for rate-limit/abuse, never raw IP
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- WhatsApp admin allowlist (E.164). Managed via /admin only.
CREATE TABLE IF NOT EXISTS admins (
  phone      TEXT PRIMARY KEY,
  label      TEXT,                          -- role label, e.g. "Principal"
  added_by   TEXT,
  added_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS audit_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  actor      TEXT NOT NULL,                 -- masked id
  channel    TEXT NOT NULL,                 -- whatsapp | portal | system
  action     TEXT NOT NULL,
  detail     TEXT,                          -- JSON; includes undo payload where relevant
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(created_at DESC);

CREATE TABLE IF NOT EXISTS media_approvals (
  filename     TEXT PRIMARY KEY,
  purpose      TEXT,
  consent_basis TEXT,
  approver     TEXT,
  review_date  TEXT,
  tier         TEXT
);

CREATE TABLE IF NOT EXISTS rate_limits (
  key          TEXT PRIMARY KEY,
  count        INTEGER NOT NULL DEFAULT 0,
  window_start INTEGER NOT NULL              -- unixepoch seconds (atomic upsert)
);
