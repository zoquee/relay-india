CREATE TABLE IF NOT EXISTS organizations (
 id TEXT PRIMARY KEY, role TEXT NOT NULL CHECK(role IN ('restaurant','ngo')),
 name TEXT NOT NULL, city TEXT NOT NULL, phone TEXT NOT NULL, registration TEXT NOT NULL,
 key_hash TEXT NOT NULL UNIQUE, pass_id TEXT UNIQUE, pass_public TEXT, counter INTEGER DEFAULT 0,
 created INTEGER DEFAULT (unixepoch())
) STRICT;
CREATE TABLE IF NOT EXISTS sessions (
 digest TEXT PRIMARY KEY, org TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 expires INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS sessions_org ON sessions(org);
CREATE TABLE IF NOT EXISTS challenges(
 token TEXT PRIMARY KEY, challenge TEXT NOT NULL, purpose TEXT NOT NULL, expires INTEGER NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS donations(
 id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 recipient TEXT REFERENCES organizations(id) ON DELETE SET NULL,
 food TEXT NOT NULL, kg REAL NOT NULL, diet TEXT NOT NULL,
 packed INTEGER NOT NULL, pickup INTEGER NOT NULL, consume INTEGER NOT NULL,
 notes TEXT NOT NULL, address TEXT NOT NULL, lat REAL NOT NULL, lon REAL NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('open','requested','confirmed','collected','cancelled')),
 code TEXT, created INTEGER DEFAULT(unixepoch()), updated INTEGER DEFAULT(unixepoch()),
 version INTEGER DEFAULT 1
) STRICT;
CREATE INDEX IF NOT EXISTS board ON donations(state,pickup);
CREATE INDEX IF NOT EXISTS by_donor ON donations(owner,updated);
CREATE INDEX IF NOT EXISTS by_recipient ON donations(recipient,updated);
CREATE TABLE IF NOT EXISTS throttles (bucket TEXT PRIMARY KEY, count INTEGER NOT NULL, expires INTEGER NOT NULL) STRICT;
