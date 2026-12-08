CREATE TABLE guide_crawl_targets (
  id TEXT PRIMARY KEY,
  url TEXT UNIQUE NOT NULL,
  county TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL CHECK(kind IN ('html','pdf')),
  state TEXT NOT NULL CHECK(state IN ('pending','active','removed')),
  proposer TEXT NOT NULL,
  reviewer TEXT
);
CREATE TABLE guide_fetch_state (
  source_id TEXT PRIMARY KEY REFERENCES guide_crawl_targets(id),
  status TEXT NOT NULL,
  sha TEXT,
  checked INTEGER NOT NULL,
  retrieved INTEGER,
  text TEXT NOT NULL DEFAULT '',
  etag TEXT NOT NULL DEFAULT '',
  modified TEXT NOT NULL DEFAULT ''
);
CREATE INDEX guide_fetch_due ON guide_fetch_state(checked);
CREATE TABLE guide_passages (
  rowid INTEGER PRIMARY KEY,
  source_id TEXT NOT NULL REFERENCES guide_crawl_targets(id),
  sha TEXT NOT NULL,
  topic TEXT NOT NULL,
  text TEXT NOT NULL,
  editor TEXT NOT NULL,
  reviewer TEXT,
  verified_at INTEGER,
  UNIQUE(source_id,sha,topic,text)
);
CREATE VIRTUAL TABLE guide_search USING fts5(text, content='guide_passages', content_rowid='rowid');
CREATE TRIGGER guide_passage_insert AFTER INSERT ON guide_passages BEGIN
  INSERT INTO guide_search(rowid,text) VALUES(new.rowid,new.text);
END;
CREATE TABLE guide_model_settings (
  id INTEGER PRIMARY KEY CHECK(id=1),
  routine TEXT NOT NULL,
  complex TEXT NOT NULL,
  replies INTEGER NOT NULL CHECK(replies BETWEEN 1 AND 100),
  monthly_micros INTEGER NOT NULL CHECK(monthly_micros BETWEEN 0 AND 20000000)
);
CREATE TABLE guide_model_events (
  event_id TEXT PRIMARY KEY,
  requested_model TEXT NOT NULL,
  adapter TEXT NOT NULL,
  elapsed_ms INTEGER NOT NULL,
  outcome TEXT NOT NULL,
  created INTEGER NOT NULL
);
