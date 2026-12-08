CREATE TABLE guide_people (
  subject TEXT PRIMARY KEY,
  member_key TEXT UNIQUE NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('member','editor','reviewer')),
  active INTEGER NOT NULL CHECK(active IN (0,1))
);
CREATE TABLE guide_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source_id TEXT NOT NULL,
  enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
  author TEXT NOT NULL,
  created INTEGER NOT NULL
);
CREATE TABLE guide_publications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source_id TEXT NOT NULL,
  version_id INTEGER NOT NULL REFERENCES guide_versions(id),
  reviewer TEXT NOT NULL,
  created INTEGER NOT NULL
);
CREATE INDEX guide_publication_current ON guide_publications(source_id,id DESC);
CREATE TABLE guide_usage (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  month TEXT NOT NULL,
  cost_micros INTEGER NOT NULL CHECK(cost_micros >= 0)
);
CREATE INDEX guide_usage_owner_month ON guide_usage(owner,month);
CREATE INDEX guide_usage_month ON guide_usage(month);
CREATE TABLE guide_fixtures (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  kind TEXT NOT NULL,
  encrypted TEXT NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX guide_fixtures_owner ON guide_fixtures(owner,expires);
