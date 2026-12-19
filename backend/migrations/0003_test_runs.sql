-- Only integration fixtures have a row. Dropping an account clears its membership.
CREATE TABLE IF NOT EXISTS test_runs (
  org TEXT PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  run TEXT NOT NULL,
  created INTEGER NOT NULL DEFAULT (unixepoch())
) STRICT;
