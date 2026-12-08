CREATE TABLE guide_resource_queue (
  id TEXT PRIMARY KEY,
  url TEXT NOT NULL,
  county TEXT NOT NULL,
  category TEXT NOT NULL,
  label TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('discovered','verified','approved','rejected','outdated')),
  reason TEXT NOT NULL,
  http INTEGER NOT NULL,
  checked TEXT NOT NULL,
  updated INTEGER NOT NULL DEFAULT 0,
  reviewer TEXT,
  UNIQUE(url,county)
);
CREATE INDEX guide_resource_status ON guide_resource_queue(status,county,id);
CREATE TABLE guide_resource_decisions (
  id INTEGER PRIMARY KEY,
  reviewer TEXT NOT NULL,
  decision TEXT NOT NULL CHECK(decision IN ('approved','rejected')),
  targets TEXT NOT NULL,
  created INTEGER NOT NULL
);
CREATE TABLE guide_impact (
  month TEXT NOT NULL,
  metric TEXT NOT NULL CHECK(metric IN ('county','topic','engagement','referral-links')),
  bucket TEXT NOT NULL,
  total INTEGER NOT NULL CHECK(total>=0),
  PRIMARY KEY(month,metric,bucket)
);
CREATE TABLE guide_impact_contributors (
  month TEXT NOT NULL,
  metric TEXT NOT NULL,
  bucket TEXT NOT NULL,
  token TEXT NOT NULL,
  PRIMARY KEY(month,metric,bucket,token)
);
CREATE TABLE guide_fixture_deletions (
  id TEXT PRIMARY KEY,
  deleted INTEGER NOT NULL
);
