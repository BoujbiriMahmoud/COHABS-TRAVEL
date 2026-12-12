# Scenario 2 Travel API

Scenario 2 uses the existing Travel service on 8083 and its SQLite volume. The jury build integrates the frontend and backend on `feat/travel-jury-demo`. The migrated live database retains the original availability records. Scenario 2 mutations were verified against isolated databases. See the [two-phone runbook](jury-demo.md) for the shared app and photo catalogue.

## Publication and confirmation

All paths start with `/api/travel` and use the existing bearer token. Responses are typed in [scenario2-model.ts](../src/features/travel/scenario2-model.ts). Errors retain `{ code, message, field? }`.

| Route | Request | Response |
| --- | --- | --- |
| GET `/terms` | — | `TermsDocument` includes the complete text, version, SHA-256, source, draft status, null effective date and the separate server-enforced `demoPolicy`. |
| POST `/availability` | Existing dates and `hostingConfirmed`, plus `terms: { accepted, version, checksum }` and `Idempotency-Key` | 201 `TravelStay`, or 200 on exact replay. Hosting confirmation and terms acceptance are separate actions. |
| POST `/availability/:id/hosting-terms` | `{ accepted, version, checksum }` | 200 `AvailabilityDetail`. The owner may explicitly accept current terms for an existing publication. |
| POST `/availability/:id/bookings` | `{ startDate, checkoutDate, insurance? }` and `Idempotency-Key` | 201 `BookingReview`, or 200 on exact replay. A quote expires at the returned `expiresAt` (up to 10 minutes). Multiple travelers can review the same dates. |
| GET `/booking-reviews/:id` | — | `BookingReview` for the traveler who opened it. |
| POST `/booking-reviews/:id/confirm` | `{ terms: { accepted, version, checksum }, simulatedFunding: 'succeed' \| 'decline' }` | 200 `ReviewConfirmation`. `booking` contains the confirmed booking only after funding succeeds. It is null on a simulated decline. The same confirmation can be replayed. |
| POST `/bookings/:id/cancel` | `{}` | Existing participant cancellation. Before the cutoff, the simulated deposit is refunded and the dates are released. |
| GET `/bookings/:id/settlement` | — | `DemoSettlement` or null. Available to participants. |

Use the full terms and the `demoOnly` marker beside an explicit, unchecked acceptance control. The first valid confirmation reserves the dates in the same transaction that records consent and simulated funding. A conflicting confirmation receives HTTP 409 and can return to select other dates. Existing listings need explicit host acceptance of the current draft. The server attaches both records to the booking at confirmation. Prior Sprint 2 bookings are preserved as legacy. See the [P0 booking decision](decisions/0007-p0-booking-confirmation.md).

On the synthetic demo server, `GET /demo/profiles` returns the three demo selectors and their assigned house and city. `POST /demo/session` issues an independent session for the selected profile. Organizer member, lease and room identifiers stay server-side.

Codes include `terms_required`, `terms_superseded`, `host_terms_required`, `funding_required`, `review_expired`, `review_not_found`, `room_booking_conflict`, `traveler_booking_conflict` and `request_conflict`. Synthetic restrictions return `synthetic_arrears`, `synthetic_damage_balance` or `synthetic_suspension`. Any failure at review or confirmation leaves existing bookings and balances intact.

## Stay operations

| Route | Behaviour |
| --- | --- |
| GET `/bookings/:id/operations` | `StayOperations` returns the operational state, countdowns, actions, synthetic evidence metadata and simulated access status. |
| POST `/bookings/:id/operations` | `{ action, capturedAt? }`. Hosts record `host_photo`, trigger `simulate_inspection` or `record_no_show`. Travelers use `check_in`, `report_arrival_damage`, `checkout_photo` and `check_out`. The server validates participant, time and state. |
| GET `/bookings/:id/condition-sample` | Booking participants can fetch the fictional sample photo when recorded as evidence. Send the bearer token. The app should label it as synthetic. |
| GET `/credits` | Promotional balance and individual host awards with expiry dates. |

The demo has one explicitly synthetic photo and no photo upload storage. `capturedAt`, when supplied, must be an ISO UTC timestamp with milliseconds. Host evidence is recorded within 24 hours before the stay. The traveler can record arrival damage within 12 hours of recorded check-in. Post-stay photos must be captured before departure and by scheduled checkout, and recorded within 24 hours of scheduled checkout. Simulated access is active only for the traveler after check-in and stops by scheduled checkout or recorded departure. The app gets a status, with no credential to use.

Check-in defaults to 18:00 and checkout to 10:00 in the destination timezone. Compose exposes `COHABS_TRAVEL_CHECK_IN` and `COHABS_TRAVEL_CHECK_OUT`. The self-service cancellation cutoff remains exactly 48 elapsed hours before check-in. Simulated deposit defaults are €100 security hold, €20 booking, €30 cleaning and €5 optional insurance. Configure each independently in integer cents using `COHABS_TRAVEL_SECURITY_HOLD_CENTS`, `COHABS_TRAVEL_BOOKING_FEE_CENTS`, `COHABS_TRAVEL_CLEANING_FEE_CENTS` and `COHABS_TRAVEL_INSURANCE_FEE_CENTS`. The simulated inspection deducts €50 from the hold per started late hour, capped at the hold. Damage charges, excess collection and no-show settlement need separate approval.

Housekeeping and inspection are simulated. The host can trigger the simulated inspection only after checkout and both condition records exist. Completion issues one promotional credit per verified completed night to the host, once per booking. Credits expire after twelve months or earlier lease end, and an ineligible account has zero usable balance. No-show, cancellation and legacy bookings receive zero credits. The annual cap, discount values and early-access window await approval. The demo has no purchase, transfer, cash-out or automatic free-night redemption.

## Verification

The regression run passed 14 API tests and 15 browser tests across desktop and two mobile viewports. It covered expiry and concurrency, both terms roles, declined funding, the exact cancellation cutoff, evidence privacy, simulated access and a completed stay with an idempotent credit award. The browser checks exercised the Sprint 2 shell and the new server-side terms gate. Scenario 2 screens remain with Claude. An additive migration and reopen on a backup copy preserved all seven publications and the original session and booking rows.
