# ADR 0004 · Travel availability and house media

Status accepted for Sprint 1.

The Travel marketplace and publishing form belong to the Community stack. An Expo-compatible calendar works with date-only strings and the assigned house’s timezone. The 14-night limit follows Sprint 1 AT-11. The server repeats all validation using its own lease assignment and conflict records.

Use the organizer’s MySQL fixture as a read-only source for a local catalogue snapshot. The export validates exactly 24 houses and selects a small set of synthetic assignments without names, emails, addresses or credentials. Demo member keys represent those assignments. The generated snapshot stays in the ignored local directory. Rerun the import when refreshing the organizer fixture and restart the API service to load it.

The reconciliation retained the snapshot to preserve stable demo assignments and avoid a runtime dependency on organizer MySQL. Keep lease boundaries and the local day checks in the API. A future live residency adapter needs an approved read-only interface and a migration plan for existing assignments.

Use a separate Node 22 service with SQLite for Travel-owned sessions and publication records. An immediate write transaction checks the actor, lease, overlaps, confirmed booking blocks and idempotency before inserting. The API opts into synthetic demo enrolment explicitly and uses server-assigned demo identities. The production identity provider and live tenancy interface require an approved contract before a pilot.

The transaction also records the request fingerprint. A unique member and request key permits replay, and database triggers reject overlapping availability by room. Existing rows stay in place and use their saved dates and required hosting consent to derive the fingerprint if needed.

Approved photo files join by organizer `houseId`. A missing approval yields a neutral house cover. The catalogue verifies SHA-256 checksums for local optimized property images and optional galleries. Discovery returns only public house metadata, approved media and room characteristics.

The API publishes to loopback by default. The opt-in LAN overlay binds it to the same Windows Wi-Fi address as Expo Go. The organizer database and Adminer keep their dedicated local stack. The iPhone app uses the Travel HTTP API.
