CREATE TABLE IF NOT EXISTS travel_sessions (
    token_hash TEXT PRIMARY KEY,
    member_key TEXT NOT NULL,
    expires_at INTEGER NOT NULL
) STRICT;

CREATE TABLE IF NOT EXISTS travel_availability (
    id TEXT PRIMARY KEY,
    member_key TEXT NOT NULL,
    lease_id TEXT NOT NULL,
    house_id TEXT NOT NULL,
    room_id TEXT NOT NULL,
    start_date TEXT NOT NULL,
    checkout_date TEXT NOT NULL,
    request_key TEXT NOT NULL,
    source TEXT NOT NULL CHECK (source IN ('demo-seed', 'demo-resident')),
    CHECK (start_date < checkout_date),
    UNIQUE (member_key, request_key)
) STRICT;

CREATE INDEX IF NOT EXISTS travel_availability_room_dates
ON travel_availability (room_id, start_date, checkout_date);

CREATE TABLE IF NOT EXISTS confirmed_room_periods (
    id TEXT PRIMARY KEY,
    room_id TEXT NOT NULL,
    start_date TEXT NOT NULL,
    checkout_date TEXT NOT NULL,
    CHECK (start_date < checkout_date)
) STRICT;

CREATE TABLE IF NOT EXISTS travel_setup (
    key TEXT PRIMARY KEY
) STRICT;
