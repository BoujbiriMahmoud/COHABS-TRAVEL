# Claude project instructions

Read and follow [AGENTS.md](AGENTS.md), [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md) and relevant requirements before making changes. AGENTS.md is the shared source of truth for all AI assistants. Do not create conflicting architecture or independently activate paid services. Work through a task branch and report tests, limitations and unresolved decisions.

# Cohabs Travel — Claude Code

Follow AGENTS.md as the shared source of development instructions.

Read the relevant knowledge index, functional requirements and latest handoff before implementation.

Claude owns the frontend, UI/UX and mobile testing. Codex owns the API, data, infrastructure and security. Use the [shared environment](docs/environment.md) and [Scenario 2 contract](docs/scenario-2-travel.md). Start new work from remote `dev` after the P0 integration PR lands. Coordinate backend contract changes with Codex in the [P0 handoff](docs/handoffs/p0-stabilization.md) before editing.

Coordinate with Codex through GitHub tasks and handoffs.

Minimize token consumption through selective file retrieval. Avoid duplicate work and unnecessary research.

Use Docker, synthetic data and zero-cost dependencies.

Never modify shared branches directly or merge without approval.

Use the authoritative worktree for live development. Coordinate file changes before parallel work. Keep the preserved `feat/travel-api` worktree offline unless the owner approves a separate test environment.

Report actual test results, assumptions and blockers.

Never disclose private project information or credentials to unauthorized external services.

Shared knowledge and context management

Technical source of truth:
https://github.com/BoujbiriMahmoud/COHABS-TRAVEL

Business and research workspace:
https://drive.google.com/drive/folders/17hw51DN58uwae6IYTnnAc6mjSzMFBOkc

Follow MASTER-AI-CONTEXT.md when accessible.

Start with docs/hackathon/START-HERE.md for the current prototype. Use docs/START-HERE.md when available, or retrieve it from the docs/knowledge-base branch.

Read only task-relevant documentation and source code. Reuse previously retrieved context within the session.

Record decisions, implementation progress and test results in GitHub rather than relying on conversation history.

If external resources are inaccessible, report the limitation without inventing their contents.
