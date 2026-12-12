# Cohabs Travel

Private hackathon project: a members-only room exchange feature designed for the existing Cohabs app. Members publish travel dates, request reciprocal exchanges, pay service and cleaning fees (simulated), and complete check-in/out. Cohabs operations can manage cleaning and temporary access entitlements.

## Project constraints

- Zero additional expenditure; open-source runtime, optional free-tier services only.
- Docker Compose first; offline demo with synthetic data.
- Organizer-provided sandbox is the intended integration target. Do not access production services or assume their schema.
- Sprint 0 frontend: React Native, TypeScript, Expo, Expo Router, and React Native Web. See the [foundation ADR](docs/decisions/0003-expo-app-foundation.md).
- Confirm organizer eligibility before reusing prior work in a submission.

## Getting started

From the Sprint 0 feature checkout, start the frontend with Docker Desktop running.

```bash
docker compose up --build -d
```

Open [localhost:8081](http://127.0.0.1:8081). The first build downloads the pinned dependencies. For startup diagnostics, use `docker compose ps` and `docker compose logs -f web`. If port 8081 is occupied, stop the other dev server or change the loopback host port in `compose.yaml`. Stop the frontend with `docker compose down`.

Run `docker compose watch` after startup to sync edits to `app` and `src` into the development container. Metro reloads the browser as changes arrive.

The demo has Feed, House, Community, Messages, and You tabs. Community opens Travel inside its own stack. The Travel landing page is the extension point for a future feature cycle. Screen records and conversations are synthetic. The frontend runs independently of the organizer database.

## Verify the foundation

From a host with Node.js 22.13 or newer, run `npm ci`, `npm run typecheck`, and `npm run lint`. With the Docker service running, run `npm run test:browser`. The checks use installed Microsoft Edge on Windows and Playwright Chromium on other platforms. Install the latter with `npx playwright install chromium` if needed. Screenshots from the 390 × 844 run land under `test-results/sprint0`.

For a custom host port, set `COHABS_TEST_BASE_URL` to the corresponding localhost URL. Use `npm run export:web` to produce the offline web bundle in `dist`.

The [UI reference review](docs/sprint-0-ui-reference.md) records the source coverage, sampled palette and typeface decision.

## Repository setup

```bash
git clone https://github.com/BoujbiriMahmoud/COHABS-TRAVEL.git
cd COHABS-TRAVEL
git switch dev
git pull --ff-only
git switch -c feat/your-feature
```

## Collaboration

- `main`: stable, reviewed baseline and demo releases.
- `dev`: integration and preview.
- Temporary branches: `feat/*`, `fix/*`, `docs/*`, `chore/*`; `hotfix/*` from main only for urgent release fixes.
- Open PRs into dev, then promote dev to main. See [CONTRIBUTING.md](CONTRIBUTING.md).
- [AGENTS.md](AGENTS.md) governs all AI-assisted changes.
- [SECURITY.md](SECURITY.md) defines private vulnerability reporting and security boundaries.

Team workspace: [Google Drive](https://drive.google.com/drive/folders/17hw51DN58uwae6IYTnnAc6mjSzMFBOkc) (access restricted).

This is an independent hackathon prototype, not an official Cohabs production service. No open-source license is granted to this repository until the team agrees on ownership and licensing.
