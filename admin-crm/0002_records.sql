CREATE TABLE crm_revision (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  revision INTEGER NOT NULL,
  initialized INTEGER NOT NULL DEFAULT 0 CHECK (initialized IN (0, 1))
);
INSERT INTO crm_revision (id, revision) VALUES (1, 0);

CREATE TABLE crm_records (
  collection TEXT NOT NULL CHECK (collection IN ('members','consent','groups','templates','events','messages','audit','plans','settings')),
  position INTEGER NOT NULL,
  body TEXT NOT NULL CHECK (json_valid(body)),
  PRIMARY KEY (collection, position)
);
