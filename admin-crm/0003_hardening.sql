CREATE TABLE crm_requests (
  actor TEXT NOT NULL,
  request_key TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (actor, request_key)
);
CREATE INDEX crm_records_member ON crm_records(collection, json_extract(body, '$.member'), position);
CREATE INDEX crm_records_due ON crm_records(collection, json_extract(body, '$.status'), json_extract(body, '$.due'));
