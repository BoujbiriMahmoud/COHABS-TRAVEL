# Shared Travel development environment

| Item | Authoritative configuration |
| --- | --- |
| Branch and approved baseline | P0 integrates the jury backend and Claude's UI from `5c3dc6c`. The [P0 handoff](handoffs/p0-stabilization.md) records the source checkpoint. Start new work from remote `dev` after the integration PR lands. |
| Active frontend and backend worktree | `.local/cohabs-travel-marketplace` relative to the main checkout. Compose Watch syncs `app/` and `src/` from here into both Metro containers. The original Expo Go container retains its foundation-worktree label and persisted Expo login. |
| Windows browser | Compose project `cohabs-travel-sprint0`, container `cohabs-travel-sprint0-web-1`, URL `http://127.0.0.1:8081`. |
| Expo Go | Same Compose project, container `cohabs-travel-sprint0-expo-go-1`, launch URL `exp://192.168.4.211:8082`. Fast Refresh uses the existing Watch process. The Wi-Fi IP comes from the ignored `.env.expo-go.local`. |
| Travel API | Compose project `cohabs-travel-sprint1`, container `cohabs-travel-sprint1-travel-api-1`. Web base URL `http://127.0.0.1:8083/api/travel`. Expo Go base URL `http://192.168.4.211:8083/api/travel`. Both bindings serve one API process. |
| Persistent Travel database | Docker volume `cohabs-travel-sprint1_travel-data`, mounted into the API at `/home/node`. SQLite file `/home/node/travel.sqlite`. Both reconciliation and pre-Sprint-2 backups are in `.local/travel/backups/` in the active worktree. |
| Organizer data | The allowlisted read-only import at `.local/travel/organizer.json` contains 24 houses and eight synthetic assignments. Source `C:\Users\pcdeh\Documents\cohabs-mock-data`. MySQL `3307` and Adminer `8089` are loopback-only. |
| Demo identity | `POST /api/travel/demo/session` defaults to Paul Publisher. Choose Broke Booker or Alex Allrounder under **You**. The browser and Expo Go reuse valid 12-hour tokens across application restarts. The API resolves member, lease, room and house for You, House and Travel. |
| Business rules | 1–14 calendar nights, arrival inclusive and checkout exclusive. Booking is confirmed only after the required terms acceptance and simulated funding. The cancellation cutoff is 48 elapsed hours before check-in. The demo defaults are 18:00 check-in and 10:00 checkout in the destination timezone. |
| Ownership | Codex owns API, data, infrastructure and security. Claude owns booking and availability management UI and mobile testing. Both use the [Scenario 2 API contract](scenario-2-travel.md). |
| Preserved handoff | `feat/travel-api` at `0b94573`, worktree `.local/cohabs-travel-api`. Container `cohabs-travel-api-api-1` is stopped and volume `cohabs-travel-api_travel-data` is retained. Port 8090 is retired from the shared environment. |

Keep the current snapshot for the demo. It preserves stable synthetic assignments and lets the app run without organizer credentials or a runtime MySQL connection. Request a reviewed read-only refresh when organizer assignments change. The API revalidates the assignment and date rules from the loaded snapshot at publication time. Same-day organizer changes require a refreshed snapshot. Test publishing with the isolated in-memory or temporary SQLite harness. Use the shared endpoint for approved demo and mobile review.

The [jury demo runbook](jury-demo.md) records the verified photos, test personas and mobile setup. The approved property galleries are stored locally for the demo.

Web and Expo Go each use one Metro worker on Windows Docker Desktop. Run browser regressions and full native bundle checks one at a time during local development. After recreating a container from the cached frontend image, copy the current `app/` and `src/` into `/workspace` once before starting Watch.

## Reconciliation checks · 12 December 2026

- The live SQLite database passed its integrity check. Six seed listings and one resident publication exactly match the pre-change backup. The organizer snapshot and checksums for all 11 original MySQL tables match the pre-change versions.
- The live browser reused its existing demo token and assigned room after reload. Both 8083 bindings returned identical assigned-room and marketplace data. The LAN client connected to both Metro and the API. iOS and Android bundles compiled, and the iOS Fast Refresh WebSocket registered. Physical-device reload and publishing remain for hands-on QA.
- Six API test groups and 12 browser regressions passed using isolated SQLite databases. Tests cover a 14-night acceptance and 15-night rejection, an availability race across two API processes, and replay for both old and new records. TypeScript and ESLint passed.
