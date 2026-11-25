# ADR 0002 — Git-backed project memory

Status: Proposed for team review, 2026-11-25.

GitHub is authoritative for specifications, source, ADRs, task status, technical handoffs. Google Drive is authoritative for business PDFs, research artifacts, branding and slides. Link rather than copy; use exact source URLs and stable IDs. No bidirectional sync, embedding service, automated ingestion or paid API. Obsidian is an optional local reader/editor of the cloned docs folder. Git is the sync mechanism; use normal branches and PRs, never parallel auto-sync of the same files. Do not commit personal Obsidian workspace settings or credentials. Use plain Markdown relative links and optional YAML metadata.

AI retrieval protocol: read AGENTS.md and docs/START-HERE.md first; then PROJECT-CONTEXT and current HANDOFF; retrieve only task-relevant linked files and exact source ranges. Never load every file or historical chat by default. Treat summaries as navigation, not proof. If source inaccessible/stale, disclose. Read actual code/tests for implementation. Update only affected notes; never store full chat transcripts. Suggested starting context budget 1,500–2,500 tokens, not a guaranteed savings metric. No secret or private data in shared prompts.

Tradeoff: manual source indexing and review are required. A graph or vector search would add little value at this scale. Revisit only if retrieval becomes demonstrably inefficient.
