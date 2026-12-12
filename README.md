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

Use the Expo Go service below for live development with Fast Refresh.

The demo has Feed, House, Community, Messages, and You tabs. Community opens the Travel marketplace and its dedicated publishing screen inside the same stack. Screen records and conversations are synthetic. Run the [Sprint 1 Travel API setup](docs/sprint-1-travel.md) to load the organizer’s read-only catalogue and enable publishing.

## Live development on an iPhone

Join the same trusted Wi-Fi on Windows and the iPhone. Install the current [Expo Go for SDK 58](https://expo.dev/go) from the App Store and allow Expo Go access to the local network.

In the feature worktree, use `ipconfig` to find the connected Wi-Fi adapter’s IPv4 address. Save that address in the ignored `.env.expo-go.local` file as `COHABS_EXPO_LAN_IP=<Wi-Fi IPv4 address>`. The optional mobile service publishes TCP port 8082 on that specific adapter. The browser service remains on loopback.

```powershell
$expoGo = @('--env-file', '.env.expo-go.local', '-f', 'compose.yaml', '-f', 'compose.expo-go.yaml')
docker compose @expoGo up -d --no-build --pull never expo-go
docker compose @expoGo exec -e CI=0 expo-go node node_modules/expo/bin/cli login --no-browser
```

The mobile service uses the same local image as the browser service. On a fresh checkout, use `docker compose build web` once before starting it. Sign in through the terminal prompt and use the same Expo account on the iPhone. The Expo CLI session is stored in the dedicated Docker volume. [Expo Go sign-in guide](https://docs.expo.dev/troubleshooting/expo-go-sign-in-required/)

Scan the Expo Go QR code with the iPhone Camera and tap **Open in Expo Go**. The launch URL is `exp://<Wi-Fi IPv4 address>:8082`. If the link cannot connect, open `http://<Wi-Fi IPv4 address>:8082/status` in iPhone Safari to check whether the device can reach Metro. [Expo connection guide](https://docs.expo.dev/troubleshooting/development-server-connection/)

Run the watcher in a separate terminal with the same `$expoGo` arguments.

```powershell
docker compose @expoGo watch --no-up expo-go
```

Saved edits to `app` and `src` sync to the running Metro service for Fast Refresh. Keep the watcher running while editing. If Windows receives a different Wi-Fi address, update the local file and run the mobile service startup command again with the new QR link. Build `web` again after dependency changes, then recreate just `expo-go`. To stop iPhone testing, stop the watcher and run `docker compose @expoGo stop expo-go`.

## Verify the foundation

From a host with Node.js 22.13 or newer, run `npm ci`, `npm run typecheck`, and `npm run lint`. With the Docker services running, run `npm run test:browser`. The checks use installed Microsoft Edge on Windows and Playwright Chromium on other platforms. Install the latter with `npx playwright install chromium` if needed. Screenshots from the 390 × 844 run land under `test-results/sprint1`.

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
