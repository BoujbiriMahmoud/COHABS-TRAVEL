# ADR 0001 — Branching and release workflow

Status: Accepted for project initialization.

Use main for stable releases, dev for integration, and short-lived task branches. Feature PRs are squash merged into dev; release PRs use merge commits into main. Preview is an environment, not another permanent branch. Urgent hotfixes branch from main and are synchronized back to dev. No force pushes or direct changes to permanent branches after initialization. Require peer review and applicable CI checks by team agreement; enforcement is subject to GitHub Free private-repo limitations.

Rationale: four contributors, short hackathon timeline, simple rollback and clear release baseline without extra cost.
