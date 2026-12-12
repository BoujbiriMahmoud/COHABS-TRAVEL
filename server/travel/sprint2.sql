CREATE TABLE travel_availability_withdrawals (
    availability_id TEXT PRIMARY KEY REFERENCES travel_availability(id),
    withdrawn_at TEXT NOT NULL
) STRICT;

CREATE TABLE travel_bookings (
    id TEXT PRIMARY KEY,
    availability_id TEXT NOT NULL REFERENCES travel_availability(id),
    traveler_key TEXT NOT NULL,
    room_id TEXT NOT NULL,
    start_date TEXT NOT NULL,
    checkout_date TEXT NOT NULL,
    request_key TEXT NOT NULL,
    request_fingerprint TEXT NOT NULL,
    check_in_at TEXT NOT NULL,
    cancellation_deadline TEXT NOT NULL,
    cancelled_at TEXT,
    cancelled_by TEXT,
    CHECK (start_date < checkout_date),
    CHECK ((cancelled_at IS NULL) = (cancelled_by IS NULL)),
    UNIQUE (traveler_key, request_key)
) STRICT;

CREATE INDEX travel_bookings_room ON travel_bookings(room_id, start_date) WHERE cancelled_at IS NULL;
CREATE INDEX travel_bookings_traveler ON travel_bookings(traveler_key, start_date) WHERE cancelled_at IS NULL;
CREATE INDEX travel_bookings_listing ON travel_bookings(availability_id);

DROP TRIGGER travel_availability_no_overlap_insert;
DROP TRIGGER travel_availability_no_overlap_update;

CREATE TRIGGER travel_availability_no_overlap_insert BEFORE INSERT ON travel_availability
WHEN EXISTS (
    SELECT 1 FROM travel_availability AS a
    WHERE a.room_id = NEW.room_id AND a.start_date < NEW.checkout_date AND NEW.start_date < a.checkout_date
      AND NOT EXISTS (SELECT 1 FROM travel_availability_withdrawals AS w WHERE w.availability_id = a.id)
)
BEGIN SELECT RAISE(ABORT, 'travel_availability_overlap'); END;

CREATE TRIGGER travel_availability_no_overlap_update BEFORE UPDATE OF room_id, start_date, checkout_date ON travel_availability
WHEN EXISTS (
    SELECT 1 FROM travel_availability AS a
    WHERE a.id <> OLD.id AND a.room_id = NEW.room_id
      AND a.start_date < NEW.checkout_date AND NEW.start_date < a.checkout_date
      AND NOT EXISTS (SELECT 1 FROM travel_availability_withdrawals AS w WHERE w.availability_id = a.id)
)
BEGIN SELECT RAISE(ABORT, 'travel_availability_overlap'); END;

CREATE TRIGGER travel_booking_guard BEFORE INSERT ON travel_bookings
BEGIN
    SELECT RAISE(ABORT, 'travel_listing_unavailable') WHERE NOT EXISTS (
        SELECT 1 FROM travel_availability AS a
        WHERE a.id = NEW.availability_id AND a.room_id = NEW.room_id AND a.member_key <> NEW.traveler_key
          AND a.start_date <= NEW.start_date AND a.checkout_date >= NEW.checkout_date
          AND NOT EXISTS (SELECT 1 FROM travel_availability_withdrawals AS w WHERE w.availability_id = a.id)
    );
    SELECT RAISE(ABORT, 'travel_booking_overlap') WHERE EXISTS (
        SELECT 1 FROM travel_bookings AS b
        WHERE b.cancelled_at IS NULL AND (b.room_id = NEW.room_id OR b.traveler_key = NEW.traveler_key)
          AND b.start_date < NEW.checkout_date AND NEW.start_date < b.checkout_date
    ) OR EXISTS (
        SELECT 1 FROM confirmed_room_periods AS b
        WHERE b.room_id = NEW.room_id AND b.start_date < NEW.checkout_date AND NEW.start_date < b.checkout_date
    );
END;

CREATE TRIGGER travel_booking_immutable BEFORE UPDATE OF
    availability_id, traveler_key, room_id, start_date, checkout_date, check_in_at, cancellation_deadline
ON travel_bookings
BEGIN SELECT RAISE(ABORT, 'travel_booking_immutable'); END;

CREATE TRIGGER travel_booking_cancel_once BEFORE UPDATE OF cancelled_at, cancelled_by ON travel_bookings
WHEN OLD.cancelled_at IS NOT NULL OR NEW.cancelled_at IS NULL
BEGIN SELECT RAISE(ABORT, 'travel_booking_cancel_once'); END;
