# ADR 0005 · Travel booking and cancellation

Status accepted for the Sprint 2 demo.

Use the existing organizer snapshot and SQLite volume. The Sprint 2 migration creates booking and withdrawal tables inside the existing startup transaction. It preserves original publications and session tokens. The member key from the existing session resolves the unique eligible organizer lease. The default synthetic enrollment is deterministic. A different persona requires a deliberate choice.

Booking stores the selected date range against the immutable availability record. SQLite immediate transactions and an insert trigger enforce exclusive overlapping dates for both the destination room and the traveler. The server verifies both leases and the destination listing inside the transaction. An idempotency key and request fingerprint identify successful booking attempts, including exact replays after restart.

Cancellation keeps its timestamp and participant key on the booking. It frees the reserved interval in the same transaction. The cutoff is the configured house-local check-in instant minus 48 elapsed hours. Check-in defaults to 15:00 for the demo. When a configured time is ambiguous, use the earlier instant. When the clock skips the configured time, reject that date. Availability withdrawals retain the original publication and leave booked stays subject to the cancellation policy.

The [Sprint 2 contract](../sprint-2-travel.md) defines projections, statuses and actions. The demo uses immediate confirmation and synthetic participant labels.
