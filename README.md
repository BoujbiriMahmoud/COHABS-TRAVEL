# Cohabs Travel

Private hackathon project: a members-only room exchange feature designed for the existing Cohabs app. Members publish travel dates, request reciprocal exchanges, pay service and cleaning fees (simulated), and complete check-in/out. Cohabs operations can manage cleaning and temporary access entitlements.

## Project constraints

- Zero additional expenditure; open-source runtime, optional free-tier services only.
- Docker Compose first; offline demo with synthetic data.
- Organizer-provided sandbox is the intended integration target. Do not access production services or assume their schema.
- Proposed stack: TypeScript, React/Vite, Node.js/Fastify, PostgreSQL, pnpm. Revisit after sandbox inspection.
- Confirm hackathon rules before implementing application code in advance.

## Getting started

This repository currently contains project governance and documentation only. Application and Docker setup will follow once the specification is approved.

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

## Shared project knowledge
Start at [docs/START-HERE.md](docs/START-HERE.md) for the project context, current handoff, indexed Drive sources and technical decisions. Open the cloned `docs` directory as an optional Obsidian vault. Git remains the source of truth for technical documentation.
