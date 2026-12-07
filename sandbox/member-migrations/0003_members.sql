CREATE TABLE portal_members (
  id TEXT PRIMARY KEY,
  identity_digest TEXT NOT NULL UNIQUE,
  access_subject_digest TEXT NOT NULL,
  display_name TEXT NOT NULL CHECK(length(display_name) BETWEEN 1 AND 48),
  show_guide INTEGER NOT NULL DEFAULT 1 CHECK(show_guide IN (0, 1)),
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0, 1))
);
