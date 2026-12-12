# Sprint 2 Travel contract

The Sprint 2 branch starts from reconciled commit `fe59a08`. Use the same [local environment](environment.md), API origin and Travel SQLite volume. Codex owns the API and data. Claude owns the booking, availability management and mobile QA experience.

## Routes

All routes below are under `/api/travel`. Use the existing bearer token and JSON header. The shared response types are in [model.ts](../src/features/travel/model.ts). Mutation routes that accept `{}` are idempotent on the resource itself.

| Method and route | Client input | Response |
| --- | --- | --- |
| POST `/demo/session` | `{}` or `{ persona }` | 201 `DemoSession`. The default is `demo-brussels`. Select `demo-paris` or `demo-london` only after a deliberate choice. Existing active sessions keep their own assignment. |
| GET `/me` | — | `MyResidence` contains the synthetic display name and the same `MyRoom` assignment returned by `/my-room`. |
| GET `/my-room`, GET `/availability`, POST `/availability` | [Sprint 1 contract](sprint-1-travel.md#api-contract) | Same route shapes, codes and availability idempotency behaviour. |
| GET `/my-availability` | — | `AvailabilityDetail[]` for the owner, including withdrawn history. |
| GET `/availability/:id` | — | `AvailabilityDetail`. Eligible visitors can read bookable listings. Owners and participants can read applicable history. Only owners get the assigned room label. Only participants see their booking objects. |
| POST `/availability/:id/bookings` | `{ startDate, checkoutDate }` and `Idempotency-Key` | 201 `Booking` or 200 on exact replay. The API derives the traveler from the session and the room and host from the available listing. |
| GET `/bookings`, GET `/bookings/:id` | — | `Booking[]` or `Booking` for the host or traveler. Each receives only the other participant’s synthetic display name. |
| POST `/availability/:id/withdraw` | `{}` | 200 `AvailabilityDetail`. Owner-only, idempotent and preserves the listing record. |
| POST `/bookings/:id/cancel` | `{}` | 200 `Booking`. Host or traveler, idempotent and preserves the cancellation record. |

`AvailabilityDetail` reports the published stay, lifecycle status, publication status, booked and remaining date ranges, server-provided `limits`, applicable bookings, and allowed actions (`book`, `withdraw`, `cancel_booking`). Drive date selection from `remainingDates`. Booking a subrange is allowed. Booking status is `confirmed`, `cancelled` or `completed`. Each booking carries `checkInAt`, `cancellationDeadline` (ISO instants), `canCancel` and `cancellationBlockedReason`. Display times in the destination timezone returned in `house.timezone`.

The server returns `{ code, message, field? }`. For 401 `unauthenticated`, display an explicit demo account choice and retain the saved session until that action. Missing or unauthorized resources return 404 (`availability_not_found` or `booking_not_found`). Ineligible members get 403 `ineligible`. Invalid date values, range order, lease coverage and duration return 422 (`invalid_date`, `date_order`, `too_early`, `lease_coverage`, `traveler_lease_coverage`, `stay_limit` or `check_in_time_unavailable`). Conflicts return 409 (`own_room`, `outside_availability`, `room_booking_conflict`, `traveler_booking_conflict`, `request_conflict`, `withdrawal_blocked` or `cancellation_blocked`). Refresh the listing after a conflict.

## Demo policy

- Both publication and booking allow 1–14 calendar nights, inclusive of arrival and exclusive of checkout. Availability must fit the host lease. Bookings must fit the published window and both leases. A traveler may have one confirmed reservation for any given date across destinations.
- `COHABS_TRAVEL_CHECK_IN` configures the demo server’s destination-local check-in time. The default **15:00 is a demo assumption**. Confirmed bookings store the resolved check-in instant and its deadline, exactly 48 elapsed hours earlier. The API blocks cancellations at or after that deadline and releases dates atomically on an eligible cancellation. An owner can withdraw an open publication with no current or future reservations.
- The allowlisted organizer snapshot supplies residency, as in Sprint 1. This is a local synthetic demo with immediate booking confirmation. Completed and expired statuses are derived from the house-local checkout date.

## Frontend handoff

Keep the current marketplace and publishing screens working while adding availability details, date selection, booking and cancellation through these routes. The House, You and Travel identity surfaces must use the same authenticated client. Use an explicit demo persona choice for test sign-in and keep bookings and participant details out of public cards. Test mutations in an isolated database.

## Verification · 12 December 2026

- Eleven API tests passed against isolated SQLite databases. They cover publication overlap and replay, independent API processes racing for the same room and traveler, lease and participant authorization, persisted bookings and cancellation just before, at and after the cutoff.
- Fifteen browser regressions passed across desktop and two mobile viewports. House, You and Travel showed the same selected assignment after reload and in a new tab. An expired token stayed blocked until an explicit account choice.
- The iOS and Android Expo Go development bundles compiled from the shared worktree. The iOS Fast Refresh WebSocket registered and the existing Expo login was verified. Physical-device booking and cancellation screens remain part of Claude’s frontend handoff.
