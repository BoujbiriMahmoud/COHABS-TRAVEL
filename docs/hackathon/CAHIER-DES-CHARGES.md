# Cahier des charges: Cohabs Travel
Decision: quality of jury demo first. Status: independent synthetic reference implementation, advance-work eligibility unverified.

## Outcome and boundaries
A member of a shared-living network can offer time in their room and arrange a reciprocal temporary stay without giving up either home base. The jury must see a real state change across two fictional accounts. Travel is proposed inside Community, not represented as an approved app integration. Brussels and New York are synthetic. No real occupants, addresses, access codes, keys, credential systems, payment, insurance, video uploads or production data. Zero paid runtime services; existing AI subscriptions are developer tooling only.

## Functional requirements and acceptance
| ID | Priority | Requirement | Acceptance |
| --- | --- | --- | --- |
| FR01 | Must | Deterministic fictional personas for Brussels, New York and an uninvolved member | Clear actor label; reset by designated reset persona returns known seed |
| FR02 | Must | Offer own room, date window, allowed destination and mode | Server derives room from actor; validates calendar dates, exclusive checkout, city, mode and conflicting availability |
| FR03 | Must | Another member requests a reciprocal swap using their synthetic room | Cannot request own room, a booked offer, or an incompatible destination; duplicate request does not create another booking |
| FR04 | Must | Both participants acknowledge house rules and accept separately | One acceptance stays pending; second acceptance reserves both rooms for the offered period; repeated acceptance does not duplicate, conflicting confirmed swaps are rejected |
| FR05 | Must | Private arrivals become available only after mutual confirmation | No detail in unauthenticated, pending or outsider payloads; nonparticipants cannot confirm or check in |
| FR06 | Must | Record participant's mock check-in | No entry code or external action; repeated check-in does not duplicate |
| FR07 | Stretch / presentation | Display fixed +3 Brussels and −3 New York credit events | Potential future model, visibly marked illustrative; no live balances or wallet writes |
| FR08 | Future | Cancellations, status history, approvals, two distinct stay segments | Pilot owner defines notice, refunds, time windows and reversals; not needed in live jury flow |

## Nonfunctional requirements
- NFR01: Docker-based startup with health check, localhost publishing and unprivileged user. No credentials. No additional application packages required by the fallback.
- NFR02: Narrow mobile layout, keyboard focus, readable contrast and labels, written statuses, alt text for illustrations, recoverable form errors.
- NFR03: Synthetic data accessible only within a local demo. Persona switching is intentionally open within that local context and is not production authentication. Enforce access checks and same-origin writes on the server. No logging of private stay details.
- NFR04: A repeatable reset and test script. Verify happy path, date/rule failures, self-swap/outsider denial, idempotency, overlaps and deployment instructions. Record what was actually run.
- NFR05: Code and docs on dev-derived task branch only. No `main` changes, no automatic merge, access change, deployment or organizer submission. Default P0 on the least complex dependency-free stack; apply organizer contracts only once verified.

## Functional design
Cohabs would remain authoritative for members, eligibility, houses, rooms, allowed media, rules and approved guest scope. Travel owns availability, proposals, separate acceptances, booking state and mock check-in. Future pilot stores two distinct stay records under one exchange, including independent dates/time zones and checkout, with a durable transition audit trail. The synthetic direct demo uses a single shared date interval for both rooms, date comparisons that treat checkout as exclusive, public offer fields versus private confirmed data, and an in-memory single-process store. Unknown backend/storage contracts are not asserted.

**Flow:** Community → Travel → publish dates → discover eligible room → request reciprocal exchange → accept separately → show synthetic arrival card → mock check-in. For jury recovery use deterministic seeded offer; do not imply seeded assumptions came from Cohabs.

| Phase | Actors | Data |
| --- | --- | --- |
| Offer/discover | Admitted demo personas | Synthetic city, room description, rules, available dates |
| Pending | Participants only | Offer, proposal, status, separate acceptance state |
| Confirmed | Participants only | Same plus explicitly simulated check-in details |
| Credit opportunity | Demo only | Fixed events; eventually linked auditable holds and settlements after approved stays |

## Travel Credits decision
Offer direct and credit stays as independent choices. One eligible night hosted earns one credit after checkout; one eligible night used costs one credit. Hold on request and release on refusal/eligible cancellation; settle exactly once, freeze disputes. Cap initial grants if approved, prohibit sale, cash-out and peer transfers, separate any approved cleaning price, and measure usable supply. This is a concept, not a financial or production integration.

## Pilot and validation gates
Legal and operations must sign off for each property and operator on lease/owner consent, visitor rules, local short-stay regime, VAT/local tax/reporting, cleaning, incident accountability, privacy and insurance. Do not promise unchanged tax status. Keep lease, rent and deposit flows unchanged by design; sign-off is still required. Plan one approved cohort, instrument offer-to-confirm and completion rates, support minutes, unused balances and city-level availability before expansion.

## Work split and milestones
1. Confirm organizer eligibility, submission format, pitch time and starter package; don't submit this advance-created branch without that clearance.
2. Suggested three-way split, owner names not assigned: member screens, exchange state/Docker, jury/demo QA.
3. Build and verify the direct path, reset, and outsider denial.
4. Rehearse on a second laptop; retain offline fallback. Add the credit concept only after the direct run is reliable.
5. Done for jury: a teammate can boot independently, complete the flow twice and explain what is working vs. simulated. Done for pilot is a different approval.

[Discovery and feasibility](DISCOVERY-FEASIBILITY.md) · [Jury script and storyboard](PITCH.md)
