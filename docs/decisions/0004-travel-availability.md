# ADR 0004 · Travel availability and house media

Status accepted for Sprint 1.

The Travel marketplace and publishing form belong to the Community stack. An Expo-compatible calendar works with date-only strings and the assigned house’s timezone. The 14-night limit follows Sprint 1 AT-11. The server repeats all validation using its own lease assignment and conflict records.

Use the organizer’s MySQL fixture as a read-only source for a local catalogue snapshot. The export validates exactly 24 houses and selects a small set of synthetic assignments without names, emails, addresses or credentials. Demo member keys represent those assignments. The generated snapshot stays in the ignored local directory. Rerun the import when refreshing the organizer fixture and restart the API service to load it.

Use a separate Node 22 service with SQLite for Travel-owned sessions and publication records. An immediate write transaction checks the actor, lease, overlaps, confirmed booking blocks and idempotency before inserting. The API opts into synthetic demo enrolment explicitly and uses server-assigned demo identities. The production identity provider and live tenancy interface require an approved contract before a pilot.

Approved photo files join by organizer `houseId`. A missing approval yields a neutral house cover. The catalogue accepts local optimized property images and optional galleries. Discovery returns only public house metadata, approved media and room characteristics.

The API publishes to loopback by default. The opt-in LAN overlay binds it to the same Windows Wi-Fi address as Expo Go. The organizer database and Adminer keep their dedicated local stack. The iPhone app uses the Travel HTTP API.
