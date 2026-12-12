# ADR 0006 · Scenario 2 review and consent

Use the existing organizer snapshot and Travel SQLite store. Scenario 2 adds an immutable terms registry, host and booking-scoped acceptances, expiring reviews, simulated funding events, stay operations, settlement and credit issuance. Preserve legacy rows and confirm existing host intent through an explicit acceptance action.

A review holds both room and traveler in a transaction. The database checks concurrent reviews and prevents a new booking insert without successful funding and matching host and traveler terms records. Confirmation revalidates the lease, listing, date range, both conflict indexes and terms before committing. The demo cancellation cutoff is measured from the destination-local check-in instant.

Store deposit quotes in integer cents. Operate only on simulated funding, attention to photo windows, simulated access and post-stay settlement. An inspection can create at most one credit award per booking. The frontend integrates against the [Scenario 2 contract](../scenario-2-travel.md). The [traceability matrix](../scenario-2-traceability.md) records unresolved source conflicts.
