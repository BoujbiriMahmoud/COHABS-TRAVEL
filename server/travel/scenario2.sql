CREATE TABLE travel_terms_versions (
    version TEXT PRIMARY KEY, checksum TEXT NOT NULL, content TEXT NOT NULL, source TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('hackathon-draft', 'approved')), effective_date TEXT
) STRICT;

CREATE TABLE travel_booking_reviews (
    id TEXT PRIMARY KEY, availability_id TEXT NOT NULL REFERENCES travel_availability(id),
    traveler_key TEXT NOT NULL, room_id TEXT NOT NULL,
    start_date TEXT NOT NULL, checkout_date TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL,
    check_in_at TEXT NOT NULL, checkout_at TEXT NOT NULL, cancellation_deadline TEXT NOT NULL,
    terms_version TEXT NOT NULL REFERENCES travel_terms_versions(version), terms_checksum TEXT NOT NULL,
    deposit_json TEXT NOT NULL, funding_status TEXT NOT NULL CHECK (funding_status IN ('unfunded', 'declined', 'funded')),
    request_key TEXT NOT NULL, request_fingerprint TEXT NOT NULL,
    CHECK (start_date < checkout_date), UNIQUE (traveler_key, request_key)
) STRICT;
CREATE INDEX travel_booking_reviews_room ON travel_booking_reviews(room_id, expires_at);
CREATE INDEX travel_booking_reviews_traveler ON travel_booking_reviews(traveler_key, expires_at);

CREATE TABLE travel_terms_acceptances (
    id TEXT PRIMARY KEY, member_key TEXT NOT NULL, role TEXT NOT NULL CHECK (role IN ('host', 'traveler')),
    availability_id TEXT NOT NULL REFERENCES travel_availability(id),
    review_id TEXT REFERENCES travel_booking_reviews(id), version TEXT NOT NULL REFERENCES travel_terms_versions(version),
    checksum TEXT NOT NULL, accepted_at TEXT NOT NULL,
    original_acceptance_id TEXT REFERENCES travel_terms_acceptances(id),
    CHECK (review_id IS NOT NULL OR role = 'host')
) STRICT;
CREATE UNIQUE INDEX travel_host_terms ON travel_terms_acceptances(availability_id, version) WHERE review_id IS NULL;
CREATE UNIQUE INDEX travel_booking_terms ON travel_terms_acceptances(review_id, role) WHERE review_id IS NOT NULL;

CREATE TABLE travel_demo_funding_events (
    review_id TEXT NOT NULL REFERENCES travel_booking_reviews(id),
    outcome TEXT NOT NULL CHECK (outcome IN ('declined', 'funded')),
    recorded_at TEXT NOT NULL,
    PRIMARY KEY (review_id, outcome)
) STRICT;

CREATE TABLE travel_demo_settlements (
    booking_id TEXT PRIMARY KEY REFERENCES travel_bookings(id),
    status TEXT NOT NULL CHECK (status IN ('refunded', 'settled')),
    refund INTEGER NOT NULL CHECK (refund >= 0), deduction INTEGER NOT NULL CHECK (deduction >= 0),
    settled_at TEXT NOT NULL
) STRICT;

CREATE TABLE travel_stay_progress (
    booking_id TEXT PRIMARY KEY REFERENCES travel_bookings(id),
    checked_in_at TEXT, checked_out_at TEXT, inspected_at TEXT, no_show_at TEXT,
    CHECK (checked_out_at IS NULL OR checked_in_at IS NOT NULL),
    CHECK (inspected_at IS NULL OR checked_out_at IS NOT NULL),
    CHECK (no_show_at IS NULL OR checked_in_at IS NULL)
) STRICT;

CREATE TABLE travel_condition_evidence (
    booking_id TEXT NOT NULL REFERENCES travel_bookings(id),
    kind TEXT NOT NULL CHECK (kind IN ('host_pre', 'arrival_damage', 'traveler_post')),
    member_key TEXT NOT NULL, captured_at TEXT NOT NULL, recorded_at TEXT NOT NULL,
    PRIMARY KEY (booking_id, kind)
) STRICT;

CREATE TABLE travel_credit_issuance (
    booking_id TEXT PRIMARY KEY REFERENCES travel_bookings(id),
    host_key TEXT NOT NULL, credits INTEGER NOT NULL CHECK (credits > 0),
    issued_at TEXT NOT NULL, expires_at TEXT NOT NULL
) STRICT;

CREATE TRIGGER travel_pending_review_guard BEFORE INSERT ON travel_booking_reviews
WHEN EXISTS (
    SELECT 1 FROM travel_booking_reviews r
    WHERE r.funding_status <> 'funded' AND r.expires_at > NEW.created_at
      AND (r.room_id = NEW.room_id OR r.traveler_key = NEW.traveler_key)
      AND r.start_date < NEW.checkout_date AND NEW.start_date < r.checkout_date
)
BEGIN SELECT RAISE(ABORT, 'travel_pending_review_overlap'); END;

CREATE TRIGGER travel_confirmation_requires_funding_and_terms BEFORE INSERT ON travel_bookings
WHEN NOT EXISTS (
    SELECT 1 FROM travel_booking_reviews r
    JOIN travel_availability a ON a.id=r.availability_id
    JOIN travel_terms_acceptances h ON h.review_id=r.id AND h.role='host' AND h.member_key=a.member_key
      AND h.version=r.terms_version AND h.checksum=r.terms_checksum
    JOIN travel_terms_acceptances original ON original.id=h.original_acceptance_id AND original.role='host'
      AND original.review_id IS NULL AND original.member_key=a.member_key AND original.availability_id=a.id
      AND original.version=r.terms_version AND original.checksum=r.terms_checksum
    JOIN travel_terms_acceptances t ON t.review_id=r.id AND t.role='traveler' AND t.member_key=r.traveler_key
      AND t.version=r.terms_version AND t.checksum=r.terms_checksum
    WHERE r.id=NEW.id AND r.availability_id=NEW.availability_id AND r.room_id=NEW.room_id
      AND r.traveler_key=NEW.traveler_key AND r.start_date=NEW.start_date AND r.checkout_date=NEW.checkout_date
      AND r.funding_status='funded'
      AND EXISTS (SELECT 1 FROM travel_demo_funding_events f WHERE f.review_id=r.id AND f.outcome='funded')
)
BEGIN SELECT RAISE(ABORT, 'travel_confirmation_evidence_required'); END;
