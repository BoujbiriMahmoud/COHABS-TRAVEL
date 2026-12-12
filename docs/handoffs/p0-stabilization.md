# P0 stabilization handoff

The P0 integration branch `feat/travel-p0-stabilization` starts at Claude's completed UI checkpoint `5c3dc6c`, which contains the previous live jury implementation `8227f83`. The recovery tag is `p0-stable-20261212`. Use the integration PR and compare its final tree with the tag as part of promotion. Start subsequent work from remote `dev` after integration.

The [environment map](../environment.md) records the active Windows worktree, LAN and loopback bindings, SQLite volume and ownership. [The three-device runbook](../jury-demo.md) covers the demo, and the [Scenario 2 contract](../scenario-2-travel.md) covers terms, funding, cancellation and concurrent confirmation.

## Reproduce the local environment

1. Use the verified commit in a clean worktree and run the [README setup](../../README.md) with the pinned package lock. The local demo uses Node 22, Expo SDK 58 and Windows Docker Desktop. Start the organizer MySQL as supplied. Run `scripts/Import-TravelOrganizer.ps1` from the app worktree to generate the sanitized eight-assignment snapshot locally in a read-only transaction.
2. Keep the approved `media.json` and `media/` files beside that snapshot. Existing demo media has 24 covers and 95 gallery photos. For a fresh install without the local approved media, the app uses the neutral fallback. The original source catalogue, private photos and live database remain local.
3. Join the trusted Wi-Fi, set the current Windows LAN address in the ignored Expo LAN environment and start Compose per the [environment map](../environment.md). Start both frontend services with the same code. Reuse the existing SQLite volume for the live room catalogue. Start no competing API.
4. For rollback, the online SQLite backup is `/home/node/travel-pre-p0-20261212.sqlite` in the existing volume. It captured ten availability rows, two bookings and their associated records. The seven original listings were present unchanged. Retain the old organizer snapshot beside the current one and coordinate any database restore with the owner.

## Verification scope

The Node API suite checks date validation, 14-night caps, transactional conflicts across processes, exact retry, three independent sessions, Alex's simultaneous incoming and outgoing stays, participant privacy, cancellation and SQLite persistence. Browser tests use isolated SQLite. Native bundle checks verify compilation and LAN routing. Physical device validation is the release owner's next step before considering `main`.
