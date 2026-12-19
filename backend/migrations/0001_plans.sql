-- Immutable snapshots. The random ID is the only lookup key visible to clients.
CREATE TABLE IF NOT EXISTS plans (
    id TEXT PRIMARY KEY CHECK (length(id) = 32),
    payload TEXT NOT NULL CHECK (json_valid(payload) AND length(payload) <= 65536),
    created_at INTEGER NOT NULL DEFAULT (unixepoch()),
    expires_at INTEGER NOT NULL DEFAULT (unixepoch() + 2592000),
    CHECK (expires_at > created_at)
) STRICT;
CREATE INDEX IF NOT EXISTS plans_by_expiry ON plans(expires_at);
CREATE INDEX IF NOT EXISTS plans_by_creation ON plans(created_at);

