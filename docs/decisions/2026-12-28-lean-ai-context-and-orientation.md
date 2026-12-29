# Keep AI ingestion, prompts and orientation lean to stop rapid usage burn

## Context

On 2026-12-28 the owner reported: “Right now when a AI system takes in this repoit uses a lot of usage quickly. FIx this”.

Measuring what an AI system ingested on startup showed five compounding token sinks:

1. **No AI/search ignore files.** `rg --files` scanned 33,280 files (~5.5 GB), including `public/` (4.83 GB, 13,012 files), `docs/superpowers/evidence/` (497 MB, 4,922 files, including base85 binary patches), `src/data/galaxyAssets.json` (20 MB), `src/data/bf2017/` (tens of MB), `docs/superpowers/landed/` (622 files), `CREDITS.md` (198 KB), `package-lock.json` (243 KB) and `.gitignore` (7.0 MB, 78,184 lines).
2. **Skill and agent prompt bloat.** 54 skills under `.claude/skills/` plus `.agents/skills/design-taste-frontend` (87 KB) and 3 `.claude/agents/` files injected 15.8 KB (~4,500 tokens) into every single turn’s system prompt, and `using-superpowers` forced skill invocation on every conversation with a 1% trigger threshold. Several packs duplicated each other or contradicted `docs/ORCHESTRATING.md` (subagent builders).
3. **Unbounded coordination issue reads.** Issue `#3001` had grown to 2,202 comments (4.33 MB, ~1.2M tokens) with no bounded reader; a raw `gh issue view 3001 --comments` blew up context immediately.
4. **High auto-compaction window and unguarded reads.** `.claude/settings.json` set `autoCompactWindow` to 400,000 tokens (crossing the 200k long-context step and re-paying for huge histories each turn), had no `permissions.deny` rules against multi-megabyte files, and `.claude/settings.local.json` was accidentally committed.
5. **Heavy mandatory startup reading.** `AGENTS.md`/`CLAUDE.md` (4.8 KB each) and `docs/SESSION.md` instructed every session to read `docs/health/RULES.md` (45.1 KB), `docs/architecture.md` (16.7 KB), a full architecture part (up to 63 KB) and a full hand-off (up to 63 KB) before editing — 70,000–120,000 tokens before writing a line of code.

## Decision

1. Add `.ignore`, `.cursorignore` and `.aiignore` excluding `public/` (except `public/sw.js`), `src/data/galaxyAssets.json`, `src/data/bf2017/`, `src/data/modelCredits.json`, `scripts/voices/delivery.json`, `scripts/fixed-aaa-models/manifest.json`, `docs/superpowers/{evidence,shots,landed}/`, `docs/research/`, `docs/gen3d/`, `docs/readme/`, `lab/`, lockfiles, `CREDITS.md`, `.gitignore` and binary media/patch extensions (`rg --files`: 33,286 → 14,119 files; 5,502.3 MB → 108.9 MB, -98.0%).
2. Tighten `.claude/settings.json`: lower `autoCompactWindow` and `CLAUDE_CODE_AUTO_COMPACT_WINDOW` from 400,000 to 160,000, set `BASH_MAX_OUTPUT_LENGTH` to 12,000, remove unused `NotebookEdit` and add `permissions.deny` `Read(...)` rules for giant generated/data/lock/archive files. Untrack and gitignore `.claude/settings.local.json`.
3. Prune the 48 third-party/conflicting skills, `.agents/skills/design-taste-frontend` and `.claude/agents/cavecrew-*`, keeping only the 5 repo-native skills (with concise single-line descriptions) plus manual-only `caveman` (`disable-model-invocation: true`): active per-turn skill/agent frontmatter drops from 15,771 bytes (~4,500 tokens) to 823 bytes (~235 tokens, -94.8%).
4. Add `scripts/coord.mjs` (`npm run coord`, tested) to fetch only the newest tail pages of `#3001` (~3.5 KB for `--last 3` vs 4.33 MB full thread, -99.9%) and open PRs in one line each, plus a `PreToolUse` guard in `scripts/hooks/claude.mjs` blocking raw `#3001` full-comment dumps.
5. Slim `AGENTS.md`/`CLAUDE.md` (4,761 → 2,893 bytes and 4,747 → 2,879 bytes, -39%), shift `docs/SESSION.md` to on-demand grep/section orientation, add `npm run test:quiet` (`vitest run --reporter=agent --silent=passed-only`, ~350 bytes on pass vs megabytes of per-test output), and split `docs/health/RULES.md` (45,081 → 11,934 bytes, -73.5%) into on-demand companion pages (`UI-RULES.md`, `COMBAT-UI.md`, `STANDING-RULES.md`).

## Consequences

- Every AI tool (Claude Code, Codex, Cursor, Windsurf, Antigravity) starts with ~95% less per-turn skill overhead, ~39% smaller entry instructions, ~73.5% smaller core rules, 98.0% less indexed/searchable byte volume, and zero risk of dumping `#3001` or `galaxyAssets.json` into context.
- Every rule and standing requirement is preserved verbatim in `docs/health/{RULES,UI-RULES,COMBAT-UI,STANDING-RULES}.md`; `grep -rn` still searches `docs/superpowers/landed/` directly.
- Third-party generic skills (`threejs-*`, `obra/superpowers`, extra `caveman` variants) are no longer shipped in `.claude/skills/`; future skills committed to the repo must be repo-specific and concise.

## Revisit when

- A new large generated manifest, archive directory or issue thread begins dominating AI reads or searches.
- Upstream models change their compaction economics or long-context pricing threshold significantly below or above 160,000 tokens.
