# ADR 0007 · Concurrent booking confirmation in P0

P0 requires two residents to review fees and accept the current terms for the same dates before they attempt confirmation. The Scenario 2 review remains valid for up to 10 minutes as a quote. Reservation happens on the first successful confirmation.

Confirmation uses the existing SQLite `BEGIN IMMEDIATE` transaction to acquire the writer lock, revalidate both leases and the room and traveler dates, and write consent, simulated funding and the booked interval together. Database triggers independently protect overlapping reservations and require matching consent and successful simulated funding. A conflicting confirmation returns HTTP 409 before recording funding. Exact replay returns the original booking.

An additive setup migration drops the former pending-review overlap trigger. It preserves bookings, reviews and past acceptance records. The review endpoint and payload stay compatible. Existing unconfirmed reviews follow the new reservation rule after the upgrade. The original timing and cancellation rule are documented in the [Scenario 2 contract](../scenario-2-travel.md).
