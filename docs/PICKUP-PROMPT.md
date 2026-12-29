# Picking up another account's work

Paste the prompt below into a fresh Claude Code session. Use one session per lane, and fill in the five slots at the top. Leave the rest as it is.

The lanes at the bottom are the open pull requests on 14 October 2026, so they will go stale. Before reusing one, check the open PRs and the “Left” section of the area’s handoff.

## The prompt

```text
You're picking up work on my portfolio site, tilakpatell.com (https://github.com/tilakpatell/tilakpatell.com). Claude sessions on my other account started it. Other sessions are working other lanes at the same time, so stay in yours.

LANE:        {{short name, e.g. "Galaxy perf"}}
START FROM:  {{main | an existing branch, e.g. origin/claude/sharp-carson-h9c6mp | an open PR, e.g. #246}}
READ FIRST:  {{the handoff, spec and plan for this lane}}
GOAL:        {{what done looks like for this session}}
MERGE:       {{yes: merge once CI is green | no: open the PR and stop}}

## What you have
You have none of those sessions' conversation history. The `Claude-Session:` links in their commit trailers won't open on this account. Everything they knew is in the repo:
- the handoffs: docs/superpowers/HANDOFF-*.md, one an area (battlefront, galaxy, universe, worlds, runtime), each with what is left; what landed is in the area’s record, docs/superpowers/landed/<area>/ and, to 2026-12-14, docs/superpowers/landed/<area>.md (search them, don't read them whole)
- the specs and plans: docs/superpowers/specs/ and plans/
- the architecture notes: docs/architecture.md, the index of ten parts under docs/architecture/
- the commit messages, which explain why
- the coordination issue, #3001 (https://github.com/tilakpatell/tilakpatell.com/issues/3001, the open issue labelled `coordination`): every lane's claims, pull requests, the owner's words, its STATE comment and its hand-over, on every account
When the docs and the code disagree, trust the code and fix the doc.

## 1. Set up
- No clone yet? Run `git clone https://github.com/tilakpatell/tilakpatell.com.git`. Work in your own worktree or clone, never in a checkout another session is using.
- Run `git fetch --all --prune`.
- Starting from main: `git checkout -b claude/<lane-slug> origin/main`.
- Starting from a branch or PR: check it out, then `git merge origin/main`. Merge, don't rebase. The repo uses merge commits, and nobody force-pushes.
- Run `npm ci`. On Windows, run the scripts from Git Bash.

## 2. Orient before writing code
- Read the coordination issue, #3001, via `node scripts/coord.mjs --area <lane>` (never `gh issue view 3001 --comments`). Then post your CLAIM there before you start. From then on, everything is posted there too: each PR, my words as you receive them, decisions, blockers, desktop runs (docs/SESSION.md, steps 2 and 3).
- Read only what you need from READ FIRST (`## Left` and `## Checks` in the hand-off) and grep `docs/architecture/` for your path (`rg -n '<path>' docs/architecture/`).
- Run `git log --oneline -15 origin/main`.
- If you started from a branch, also run `git log origin/main..HEAD` and `git diff --stat origin/main...HEAD`. That's the unfinished work you're inheriting. A commit marked WIP lists what was verified and what wasn't, so believe only the verified parts.
- List the open PRs concisely with `node scripts/coord.mjs --prs`. Don't edit another open PR's files unless the PR is in your lane.
- Run the area as it is now, using the "How to check" or "Checking it" steps in its handoff.
- Then tell me, in a few lines: what's done, what's half-done, what you'll do this session, and which files you expect to touch. Carry on without waiting, unless the goal is unclear or the work would cross into another lane.

## 3. Rules
The whole of a session, from its branch to its merge, is docs/SESSION.md; what a change must write down, and where, is docs/DOCUMENTING.md. Read them only when you need a detail or template; a pull request whose code changed with no page changed fails its Docs check.
Follow the owner's standing rules (`docs/health/RULES.md`, full detail in `docs/health/STANDING-RULES.md`). These are the easiest to break:
- Phones use Classic only. On phone sizes check the blocked route and the Classic page. Use a supported tablet for touch gameplay, including work resumed from older lanes.
- Game rules and other pure logic go in tested modules (rules.js and the like), apart from the drawing. Write the tests first.
- No runtime calls to asset services. Fetch or generate assets ahead of time, commit them, and credit them.
- Never print or commit a key. MESHY_API_KEY and SKETCHFAB_API_TOKEN live only in .env.local. If this machine doesn't have them and the task needs them, stop and tell me.
- A new 3D model is made with scripts/gen3d (see its README and docs/architecture.md), not Meshy or a Sketchfab search: from a reference picture or a prompt, judged on its four-view sheet for accuracy before it ships. Only the owner's desktop has the GPU for it: if this machine isn't it, open a GitHub issue labelled `gen3d` (title = name, body = what/prompt/image, or several pictures) and the desktop's runner opens the PR. Voice lines likewise: once your lines are on main (or listed in the body as `who: line`), open an issue labelled `voices` and the desktop makes the recordings and opens the PR (scripts/voices/README.md).
- Every scene:
  - starts from lib/device's tier
  - lowers itself under lib/three/pace
  - loads only when near
  - disposes itself when you leave
  Textures stay within the spec's limits.
- British spelling, curly quotes, plain sentences. Comments say why.
- Don't change content in src/data/ (roles, projects, résumé) unless the goal says to. No sequel-trilogy Star Wars.
- Use the repo's skills (.claude/skills/) where they fit (`desktop-jobs`, `measuring-a-built-place`, `orchestrating-lanes`, `porting-a-home-station`, `using-characters`; `/caveman` for terse replies).
- docs/architecture/, README.md and the backlog are shared by every session. Edit only your own area's part of each, and keep it small.

## 4. Check
- Run `npm run lint`, `npm test`, `npm run build`, `node scripts/health.mjs --check --skip build` and `node scripts/docs-check.mjs`.
- For anything visible, run `node scripts/autopilot-check.mjs --routes <the routes you touched>`. Then open the screenshots and look at them. Add `--phone` for Classic layout changes.
- Never skip or quieten a test. If something is red, fix it.

## 5. Ship
- Commit messages are one plain sentence about what changed. The body says why, with numbers where you measured.
- Commit and push at every green step and at least every 30 minutes, and open the PR (as a draft if need be) at your first push. Nothing lives only in this container: the session can stop at any moment. Edit your STATE comment on #3001 at every push.
- Merge origin/main in again just before your last push.
- Push, then open a PR to main, or push to the PR you started from.
  - The title is plain.
  - The body has the summary, the numbers, the checks you ran and the screenshots.
- Use whatever GitHub tools you have: gh or the GitHub MCP. If you have neither, push the branch and give me the compare link.
- If MERGE is yes: wait for the CI check to pass, then merge with a merge commit. Never merge red. Never force-push. Never merge a PR outside your lane.

## 6. Hand off, in the same PR
- Update the area’s handoff, docs/superpowers/HANDOFF-<area>.md (one of battlefront, galaxy, universe, worlds, runtime; a new area gets a new one), keeping its sections:
  - **Left**, in order. Each item says where it is and what done looks like.
  - **The owner’s rules** for the area, kept as they were.
  Write it so a session on either account can pick up with no history.
- Add what landed to the area’s record as a new file, docs/superpowers/landed/<area>/<date>-<slug>.md (node scripts/docs-entries.mjs new landed <area> "<its name>"): its name, the date, where it is in the code, the PR number, the numbers measured. Never add a line to a page other pull requests add to.
- If you finished a backlog item, tick it. If you found something outside your lane, add it to the backlog rather than doing it.
- Bring your STATE comment on #3001 up to date and post a HANDOVER comment that links it (docs/SESSION.md, step 8).
- End with a short report:
  - what changed
  - the PR link
  - the checks you ran and the numbers
  - what's left
  - any file you touched outside your lane
```

## What to pick up

What is open in an area is the “Left” section of its hand-off; what other sessions are on now is the open pull requests. Take an item from the “Left” section of a handoff, and start from `main`.
