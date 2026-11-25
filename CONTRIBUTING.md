# Contributing

## Branches
- main: reviewed, stable demo releases only.
- dev: shared integration/preview branch.
- feat/<topic>, fix/<topic>, docs/<topic>, chore/<topic>: start from current dev.
- hotfix/<topic>: start from main, PR into main, then merge main back into dev.

## Daily workflow
1. Pick an issue and agree ownership.
2. Run `git switch dev && git pull --ff-only`.
3. Run `git switch -c feat/short-topic`.
4. Make focused changes; test locally; commit with a clear conventional prefix (feat, fix, docs, chore, test, refactor).
5. Push your branch and open a PR targeting dev. Request one teammate review. Require passing applicable checks and resolve review comments before merging.
6. Squash merge feature PRs and delete temporary branches. Promote dev to main with a reviewed merge commit (not squash), preserving shared history.

Never force-push or delete main/dev. Do not push directly to either after initialization. Do not approve your own PR. If server-side enforcement is unavailable on the private free repository, these remain mandatory team conventions. Do not introduce paid services or expose organizer data. For release tags use v0.x.y-alpha, v0.x.y-beta, and v1.0.0-hackathon. Tags are created only for actual milestones.

## Definition of done
Acceptance criteria met; relevant tests pass; authorization and failure paths covered; no secrets; docs updated; dependency license and security findings reviewed. Clearly label mocked integrations. Keep PRs small.
