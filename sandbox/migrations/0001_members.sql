CREATE TABLE fixture_members (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  paid_through INTEGER
);

INSERT INTO fixture_members (id, display_name, paid_through) VALUES
  ('community', 'Jordan (Community)', NULL),
  ('premium', 'Casey (Premium)', unixepoch() + 31536000),
  ('expired', 'Taylor (Expired)', unixepoch() - 86400);

CREATE TABLE sandbox_sessions (
  digest TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES fixture_members(id),
  expires_at INTEGER NOT NULL
);
CREATE INDEX sandbox_session_expiry ON sandbox_sessions(expires_at);

CREATE TABLE sandbox_replies (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES fixture_members(id),
  month TEXT NOT NULL,
  reserved_microusd INTEGER NOT NULL CHECK (reserved_microusd > 0)
);
CREATE INDEX sandbox_reply_member_month ON sandbox_replies(member_id, month);
CREATE INDEX sandbox_reply_month ON sandbox_replies(month);

CREATE TABLE sandbox_conversations (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES fixture_members(id),
  topic TEXT NOT NULL,
  reply TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX sandbox_conversation_owner ON sandbox_conversations(member_id, expires_at);
CREATE INDEX sandbox_conversation_expiry ON sandbox_conversations(expires_at);
