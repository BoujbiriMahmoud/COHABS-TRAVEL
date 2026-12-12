# Instructions for AI-assisted development

Applies to all contributors and assistants (ChatGPT, Claude and others). Read README, CONTRIBUTING, SECURITY and relevant docs before changing code. Human-approved requirements and decisions take precedence.

For Sprint 1, use the [shared environment](docs/environment.md) and [Travel API contract](docs/sprint-1-travel.md#api-contract). The approved baseline is `feat/travel-marketplace` at `29e78bf` and its subsequent reconciled commits. Codex owns the API, data, infrastructure and security. Claude owns the frontend, UI/UX and mobile testing. Agree on any contract change before implementing it. Coordinate edits in the shared worktree, and obtain owner approval before activating another backend or changing the live ports, database or frontend watch target.

- Product: Cohabs Travel is a proposed feature within the Cohabs app, demonstrated as a standalone mobile-first module.
- Proposed stack: TypeScript, React/Vite, Node.js/Fastify, PostgreSQL, Drizzle, Zod, pnpm, Docker Compose. Confirm versions and adapt to organizer sandbox; no speculative production integrations.
- Keep domain logic independent of member/property/authentication, payment, access and cleaning adapters. Mock by default. Cohabs is authoritative for member/room records; use authorized read-only interfaces unless explicitly approved.
- Zero incremental spend; open-source core, optional free tiers only. No paid APIs, billing activation or automatic upgrades. No runtime AI dependency.
- Use synthetic data only. Never upload organizer data, credentials, keys, real resident information, private footage or proprietary code to external services without authorization.
- Enforce authorization server-side; deny by default; verify ownership and membership; validate inputs; keep booking transitions transactional and idempotent. No real payment or lock operations in demo.
- Keep secrets out of Git; use environment variables and safe examples. No unsafe CORS, auth bypass, disabled TLS verification or privileged containers.
- Work on a task branch, not main/dev, and keep changes narrow. Do not override existing work. Do not merge, deploy or modify repo permissions without explicit authorization.
- Add tests for success, failure and cross-user access. Run applicable checks and report exact results, untested behavior, dependencies and blockers. Do not claim a feature is secure or functional without evidence.
- Record architecture changes in docs/decisions. Confirm advance-development rules before implementing hackathon features.
