# Shared Sprint 1 environment

| Item | Authoritative configuration |
| --- | --- |
| Branch and approved baseline | `feat/travel-marketplace`, based on `29e78bf6eafabc6cf5b3da6582d0a710e1fcbf45`. Reconciled application code at `bdeb5da1196a086c5cac4ef70cc5e3ec660c53ea`. |
| Active frontend and backend worktree | `.local/cohabs-travel-marketplace` relative to the main checkout. Compose Watch syncs `app/` and `src/` from here into both Metro containers. The original Expo Go container retains its foundation-worktree label and persisted Expo login. |
| Windows browser | Compose project `cohabs-travel-sprint0`, container `cohabs-travel-sprint0-web-1`, URL `http://127.0.0.1:8081`. |
| Expo Go | Same Compose project, container `cohabs-travel-sprint0-expo-go-1`, launch URL `exp://192.168.4.211:8082`. Fast Refresh uses the existing Watch process. The Wi-Fi IP comes from the ignored `.env.expo-go.local`. |
| Travel API | Compose project `cohabs-travel-sprint1`, container `cohabs-travel-sprint1-travel-api-1`. Web base URL `http://127.0.0.1:8083/api/travel`. Expo Go base URL `http://192.168.4.211:8083/api/travel`. Both bindings serve one API process. |
| Persistent Travel database | Docker volume `cohabs-travel-sprint1_travel-data`, mounted into the API at `/home/node`. SQLite file `/home/node/travel.sqlite`. Snapshot backup from reconciliation at `.local/travel/backups/travel-pre-reconciliation-20261212.sqlite` in the active worktree. |
| Organizer data | The allowlisted read-only import at `.local/travel/organizer.json` in the active worktree contains 24 houses and seven synthetic assignments. Source `C:\Users\pcdeh\Documents\cohabs-mock-data`. MySQL `3307` and Adminer `8089` are loopback-only. |
| Demo identity | The API assigns one of two synthetic residents through `POST /api/travel/demo/session`. The client reuses its 12-hour bearer token across reloads in the same browser tab or native project sandbox. The API resolves member, lease, room and house. |
| Business rules | 1–14 calendar nights, house-local today, arrival inclusive and checkout exclusive, confirmed booking and published availability conflicts blocked. The API serves date limits from the same policy it enforces. |
| Ownership | Codex owns API, data, infrastructure and security. Claude owns frontend, UI/UX and mobile testing. Both use the [Sprint 1 API contract](sprint-1-travel.md#api-contract). |
| Preserved handoff | `feat/travel-api` at `0b94573`, worktree `.local/cohabs-travel-api`. Container `cohabs-travel-api-api-1` is stopped and volume `cohabs-travel-api_travel-data` is retained. Port 8090 is retired from the shared environment. |

Keep the current snapshot for the demo. It preserves stable synthetic assignments and lets the app run without organizer credentials or a runtime MySQL connection. Request a reviewed read-only refresh when organizer assignments change. The API revalidates the assignment and date rules from the loaded snapshot at publication time. Same-day organizer changes require a refreshed snapshot. Test publishing with the isolated in-memory or temporary SQLite harness. Use the shared endpoint for approved demo and mobile review.

Claude’s next frontend and mobile QA work starts from this baseline. The existing API paths and response shapes still apply. The contract now exposes additional limit values and optional field errors. The marketplace retains the neutral fallback for all 24 houses until approved property photos are available.

## Reconciliation checks · 12 December 2026

- The live SQLite database passed its integrity check. Six seed listings and one resident publication exactly match the pre-change backup. The organizer snapshot and checksums for all 11 original MySQL tables match the pre-change versions.
- The live browser reused its existing demo token and assigned room after reload. Both 8083 bindings returned identical assigned-room and marketplace data. The LAN client connected to both Metro and the API. iOS and Android bundles compiled, and the iOS Fast Refresh WebSocket registered. Physical-device reload and publishing remain for hands-on QA.
- Six API test groups and 12 browser regressions passed using isolated SQLite databases. Tests cover a 14-night acceptance and 15-night rejection, an availability race across two API processes, and replay for both old and new records. TypeScript and ESLint passed.
