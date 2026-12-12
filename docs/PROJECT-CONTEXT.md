---
id: CTX-001
status: provisional
updated: 2026-11-25
---
# Project context

## Product
Cohabs Travel: proposed members-only room exchange feature for the existing Cohabs app. Members publish travel availability, discover and request swaps, approve reciprocal bookings, pay simulated service/cleaning fees, receive booking details after confirmation, submit room-condition evidence at check-in/out, and trigger cleaning. Temporary access is simulated. Credit-based exchanges are future scope. No real payment, locks or production data.

## Constraints
Four-person hackathon team; zero additional spend; open-source runtime, optional eligible free tiers; Docker-first offline demo. Organizers will provide a ready-to-run environment with fake Cohabs data; exact schema, APIs, authentication and development-before-event rules are unknown. No organizer data leaves approved systems without authorization.

## Technical direction (provisional)
TypeScript, React/Vite, Node/Fastify, PostgreSQL, Drizzle, Zod, pnpm, Docker Compose. Keep business domain and integration adapters independent. Public recruitment clues suggest React Native/React/Node/TypeScript, not proof of the production stack. Reassess on sandbox delivery.

## Workflow
main = stable; dev = integration; task branches + peer-reviewed PRs. Technical source of truth is GitHub; Drive stores business documents and assets. See [knowledge map](START-HERE.md), [sources](SOURCE-INDEX.md), [handoff](HANDOFF.md).

## Outstanding decisions
Hackathon rules, organizer interfaces, authentication, architecture, legal/insurance and cleaning cost validation. No production launch authorized.
