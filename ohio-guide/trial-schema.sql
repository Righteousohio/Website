CREATE TABLE guide_trial_control (
  id INTEGER PRIMARY KEY CHECK (id=1),
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0,1)),
  halted INTEGER NOT NULL DEFAULT 0 CHECK (halted IN (0,1))
);
INSERT OR IGNORE INTO guide_trial_control (id) VALUES (1);

CREATE TABLE guide_trial_usage (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  case_name TEXT NOT NULL DEFAULT '',
  outcome TEXT,
  model TEXT NOT NULL,
  month TEXT NOT NULL,
  reserved_micros INTEGER NOT NULL CHECK (reserved_micros>0),
  actual_micros INTEGER CHECK (actual_micros>=0),
  provider_ref TEXT,
  elapsed_ms INTEGER CHECK (elapsed_ms>=0),
  input_tokens INTEGER CHECK (input_tokens>=0),
  output_tokens INTEGER CHECK (output_tokens>=0),
  status TEXT NOT NULL CHECK (status IN ('pending','unconfirmed','reported','reconciled')),
  UNIQUE(provider,provider_ref)
);
CREATE INDEX guide_trial_month ON guide_trial_usage(month);

CREATE TABLE guide_trial_staff (
  subject TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('reviewer','operator')),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1))
);
