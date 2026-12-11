-- Cloudflare D1 schema for the event booking API.
-- Mirrors backend/src/database/schema.ts (SQLite), money stored in integer cents,
-- timestamps stored as ISO-8601 UTC strings.

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT    NOT NULL,
  email         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT    NOT NULL,
  role          TEXT    NOT NULL CHECK (role IN ('user', 'admin')),
  created_at    TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  event_code          TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  name                TEXT    NOT NULL,
  venue               TEXT    NOT NULL,
  category            TEXT    NOT NULL CHECK (category IN ('concert', 'conference', 'sports', 'theatre')),
  event_date          TEXT    NOT NULL,
  ticket_price_cents  INTEGER NOT NULL CHECK (ticket_price_cents >= 0),
  seats_available     INTEGER NOT NULL CHECK (seats_available >= 0)
);

CREATE INDEX IF NOT EXISTS idx_events_event_date ON events (event_date);

CREATE TABLE IF NOT EXISTS bookings (
  id                      INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id                 INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  event_id                INTEGER NOT NULL REFERENCES events (id) ON DELETE CASCADE,
  tickets                 INTEGER NOT NULL CHECK (tickets >= 1),
  price_per_ticket_cents  INTEGER NOT NULL,
  total_price_cents       INTEGER NOT NULL,
  status                  TEXT    NOT NULL CHECK (status IN ('confirmed', 'cancelled')),
  booked_at               TEXT    NOT NULL,
  cancelled_at            TEXT
);

CREATE INDEX IF NOT EXISTS idx_bookings_user ON bookings (user_id, booked_at);

CREATE TABLE IF NOT EXISTS meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
