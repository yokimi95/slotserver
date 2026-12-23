CREATE TABLE IF NOT EXISTS accounts (
 id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL COLLATE NOCASE,
 hash BLOB NOT NULL, admin INTEGER NOT NULL, blocked INTEGER NOT NULL DEFAULT 0,
 balance INTEGER NOT NULL DEFAULT 0 CHECK(balance>=0), created INTEGER DEFAULT (unixepoch()),
 UNIQUE(email,admin)
);
CREATE UNIQUE INDEX IF NOT EXISTS single_owner ON accounts(admin) WHERE admin=1;
CREATE TABLE IF NOT EXISTS sessions (
 token BLOB PRIMARY KEY, uid INTEGER NOT NULL REFERENCES accounts(id), expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS requests (
 id INTEGER PRIMARY KEY, uid INTEGER NOT NULL REFERENCES accounts(id),
 amount INTEGER NOT NULL CHECK(amount>0), reference TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','declined')),
 created INTEGER DEFAULT (unixepoch()), decided INTEGER, reviewer INTEGER REFERENCES accounts(id),
 note TEXT NOT NULL DEFAULT '', nonce TEXT NOT NULL, UNIQUE(uid,nonce)
);
CREATE UNIQUE INDEX IF NOT EXISTS one_pending ON requests(uid) WHERE status='pending';
CREATE TABLE IF NOT EXISTS events (
 id INTEGER PRIMARY KEY, uid INTEGER NOT NULL REFERENCES accounts(id), actor INTEGER NOT NULL REFERENCES accounts(id),
 kind TEXT NOT NULL, delta INTEGER NOT NULL, balance INTEGER NOT NULL,
 stake INTEGER NOT NULL DEFAULT 0, payout INTEGER NOT NULL DEFAULT 0, game INTEGER,
 detail TEXT NOT NULL, note TEXT NOT NULL, created INTEGER DEFAULT (unixepoch()),
 nonce TEXT NOT NULL, UNIQUE(actor,nonce)
);
CREATE INDEX IF NOT EXISTS player_events ON events(uid,id);

-- Append-only configuration history. The newest row per game is active.
CREATE TABLE IF NOT EXISTS game_settings (
 id INTEGER PRIMARY KEY, game TEXT NOT NULL, actor INTEGER NOT NULL REFERENCES accounts(id),
 rtp INTEGER NOT NULL CHECK(rtp BETWEEN 8000 AND 9900),
 purchases INTEGER NOT NULL CHECK(purchases IN (0,1)),
 created INTEGER NOT NULL DEFAULT (unixepoch()), nonce TEXT NOT NULL, UNIQUE(actor,nonce)
);
CREATE INDEX IF NOT EXISTS latest_setting ON game_settings(game,id);
