CREATE TABLE auth0_dev_transactions (
  state_digest TEXT PRIMARY KEY,
  verifier TEXT NOT NULL,
  nonce TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX auth0_dev_transaction_expiry ON auth0_dev_transactions(expires_at);

CREATE TABLE auth0_dev_sessions (
  token_digest TEXT PRIMARY KEY,
  subject_digest TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX auth0_dev_session_expiry ON auth0_dev_sessions(expires_at);
