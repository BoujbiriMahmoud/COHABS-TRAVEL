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

CREATE TABLE IF NOT EXISTS travel_publication_fingerprints (
    availability_id TEXT PRIMARY KEY REFERENCES travel_availability(id),
    fingerprint TEXT NOT NULL
) STRICT;

CREATE TRIGGER IF NOT EXISTS travel_availability_no_overlap_insert
BEFORE INSERT ON travel_availability
WHEN EXISTS (
    SELECT 1 FROM travel_availability
    WHERE room_id = NEW.room_id AND start_date < NEW.checkout_date AND NEW.start_date < checkout_date
)
BEGIN
    SELECT RAISE(ABORT, 'travel_availability_overlap');
END;

CREATE TRIGGER IF NOT EXISTS travel_availability_no_overlap_update
BEFORE UPDATE OF room_id, start_date, checkout_date ON travel_availability
WHEN EXISTS (
    SELECT 1 FROM travel_availability
    WHERE id <> OLD.id AND room_id = NEW.room_id
      AND start_date < NEW.checkout_date AND NEW.start_date < checkout_date
)
BEGIN
    SELECT RAISE(ABORT, 'travel_availability_overlap');
END;
