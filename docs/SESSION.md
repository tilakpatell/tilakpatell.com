# A session, from its start to its merge

What every session does, whoever runs it: Claude Code on the web, in the desktop app, in a terminal or an IDE; Codex; any other agent; a person too. **These steps are mandatory.** Work reaches `main` one way, as a pull request that is green and then merged, with the change written down in it. The steps are in order; a step that does not apply is skipped, never reordered. What holds each step, on the machine, in CI and before the deploy, is the last section of this page.

## 1. Start

```bash
git fetch origin main
git checkout -b <branch> origin/main      # or the branch your harness named: use that one and no other
npm ci                                     # also puts the git hook in place (the docs gate before a push)
```

- **The branch.** If the harness names a branch (Claude Code on the web does), work on it. Otherwise `claude/<slug>`, `codex/<slug>` or `<tool>/<slug>`, cut from `origin/main` today, not from a checkout of last week. Nothing is committed on `main` itself.
- **Your own checkout.** A worktree or a clone of your own, never the folder another session is working in.
- **Continuing a branch or a pull request?** Check it out and `git merge origin/main`. Merge, never rebase: the repository keeps merge commits and nobody force-pushes. A branch that added lines to a page that takes no more (a record under `docs/superpowers/landed/`, the decisions’ index, `proofs/Proofs.lean`, the rows of `docs/stack/lean.md`) then runs `node scripts/docs-entries.mjs unshare`, which moves those lines into files of their own and puts the pages back as `main` has them (`docs/DOCUMENTING.md`, “An entry is a file”): GitHub ignores the union merge `.gitattributes` gives those pages, so only a branch that does not touch them stays mergeable as others land.

### Cloud asset credentials

Sessions working on assets may use the keys bound to their own environment. A checkout alone gives no access. Check presence without printing values. With shell tracing off, map only the names needed by the command.

- For Cloudflare R2, the S3 pair is `ACCESSKEY` and `SECRETKEY`, or `ACCESS_KEY` and `SECRET_ACCESS_KEY` in an environment that names them so: check which is set before calling a key missing. Use `R2_ACCESS_KEY_ID="${ACCESSKEY:-${ACCESS_KEY:?}}" R2_SECRET_ACCESS_KEY="${SECRETKEY:-${SECRET_ACCESS_KEY:?}}" node <script>` for a command that needs them. See [Cloudflare](stack/cloudflare.md).
- For Meshy, use `MESHY_API_KEY="${MESHY:?}" node <script>` for the assigned Meshy task.

If the standard variables are already set, use them directly. On a Cloud machine with a configured HTTPS proxy, Node 22.21+ and 24.5+ can use it with `NODE_USE_ENV_PROXY=1 NODE_USE_SYSTEM_CA=1` for the command. Keep TLS verification on. Never paste a key in a handover, a log or a pull request. If a binding is missing, record only its name. A local audit and a check against private storage are separate results.

## 2. Orient, before any code (on demand)

Keep startup context small — never read large docs or the coordination thread whole:

1. **The part you will change:** `rg -n '<path>' docs/architecture/` and read only the matching entry (not `docs/architecture.md` or a 60 KB part whole). In its hand-off (`docs/superpowers/HANDOFF-*.md`), read only `## Left` and `## Checks` (plus any matching file under `docs/superpowers/left/<area>/`). Check prior work with `grep -rn '<a name>' docs/superpowers/landed/`, never by reading the record.
2. **The rules:** `docs/health/RULES.md` (core architecture and summary); open its companion pages (`UI-RULES.md`, `COMBAT-UI.md`, `STANDING-RULES.md`) only when your change touches UI, combat UI or 3D scenes/assets. Open `docs/README.md` only when you need to find an unfamiliar folder.
3. **Recent work and open PRs:** `git log --oneline -15 origin/main` and `node scripts/coord.mjs --prs` (one line per open PR; inspect files only for PRs in your area). Leave another session’s files alone.
4. **The coordination issue ([#3001](https://github.com/tilakpatell/tilakpatell.com/issues/3001)):** run `node scripts/coord.mjs --area <area>` (or `--last 10`, `--index`) — never `gh issue view 3001 --comments` (2,200+ comments, 4+ MB). Then post your `CLAIM` there. Work another lane has claimed is talked over there, or left to it (`docs/health/STANDING-RULES.md`).

When a doc and the code disagree, the code is right and the doc is fixed in this session’s pull request.

## 3. Work

- One piece of work a pull request. A second idea is a line in the hand-off’s “Left”, not a second change in the same branch.
- The standing rules: `docs/health/RULES.md`, with “The owner’s standing rules” (for anything drawn, loaded or said).
- A rule or any pure logic gets its test first, beside the file.
- A new dependency gets its page under `docs/stack/` before its first import.
- **Post and push as you go.** Each pull request, the owner’s words as received (word for word), a decision, a blocker or a desktop run is a comment on the coordination issue, and the lane’s `STATE` comment is edited at every push. Commit and push at every green step and at least every 30 minutes, with the pull request opened at the first push (step 6): a session can stop at any moment, and what is not pushed is lost.

## 4. Write it down

Every change leaves its page, in the same pull request as the code. `docs/DOCUMENTING.md` says which page a change writes and the shape each page keeps. In short:

| the change | the page |
| --- | --- |
| how a part works, where it lives, a save, a dev hook, a check | its entry in its part of the map, `docs/architecture/<part>.md` |
| a new folder under `src/` | a new entry there (the measure fails without one) |
| a choice between ways | a new file in `docs/decisions/` (no row: the index is the folder) |
| work finished, or left unfinished, in an area | a new file in the area’s record (`docs/superpowers/landed/<area>/`); the line out of the hand-off’s “Left”, a new one as a file under `docs/superpowers/left/<area>/` |
| a dependency added, upgraded or dropped | its page in `docs/stack/` |
| a rule every session must keep | `docs/health/RULES.md` |

A change that alters nothing a page describes says so in one line of a commit message: `Docs: none, <why>`. A commit is read by every gate, on the machine, in CI and at the deploy; the pull request’s body is read by CI and the deploy, not by the hook before a push, so the commit is the place. Battlefront is left out: a change to its files needs no page (`docs/DOCUMENTING.md`, “What is left out”).

## 5. Check

```bash
npm run lint
npm test
npm run build
node scripts/health.mjs --check --skip build
node scripts/docs-check.mjs
```

All five green, here, before the pull request is marked ready or merged (step 7). A push before then (step 3: at every green step, at least every 30 minutes) need not wait for them: its commit says WIP and lists what was and was not checked. The last of the five still runs as you push (step 6): a push whose code changed with no page and no `Docs: none` line is refused, so a change’s page goes up with its first code. Anything a visitor sees is also looked at in a browser (`node scripts/autopilot-check.mjs --routes <the routes touched>`, or the area’s own check script, named in its architecture entry). A red check is fixed; a test is never skipped, quietened or deleted to get green.

## 6. Open the pull request

1. Commit: a plain sentence saying what changed; the body says why, and the numbers where something was measured. No model’s name in a commit, a pull request or a comment in the code.
2. `git push -u origin <branch>`. The docs gate runs first (the git hook, and in Claude Code the session’s own hook); a refused push is answered with the page or the line it asks for, never with `--no-verify`.
3. Open the pull request to `main` with the template’s four headings filled in (`.github/pull_request_template.md`): what changed, why, the checks that ran, the docs. Open it at once, even as a draft, so other sessions can see which files are taken.

## 7. Merge

A pull request is merged by the session that opened it, once all of this holds:

- The work is whole. Nothing half-done reaches `main`.
- Every check that ran is green: `Scope`, `CI` (which holds every page to its shape), the four `Tests`, `AI` (and its three `every model draws`, when a model changed), `Docs` (the change and its page), the three `Worlds`, `Light against its reference` (on a train and on `main`, as the `Worlds`: `scripts/light/bench.mjs --ci`, red when a path the site draws a ship in has drifted further from the reference renderer than its baseline) and the four `Multiplayer`. None is evidence alone: a check that runs is one the change can break ([the decision](decisions/2026-12-14-ci-runs-what-a-change-can-break.md)), so a red one is fixed before the merge, never explained round. A `Multiplayer` or `Worlds` job that failed in the harness and not in the change (two pages drawing in software: 3 of 23 `Multiplayer` runs were red over 2026-12-11 to 13) is run again once, that job alone; red twice is the change’s.
- A check still running is not green: nothing merges while one runs.
- `Gate` (the last job of `ci.yml`) sums the CI workflow: red when any job in it failed or was cancelled, green when each passed or was skipped for the change. It is the one name GitHub needs: once the owner switches the merge queue on, its required checks are `Gate` and `Docs`, and both workflows run on the queue’s commit (`merge_group`) as well, `ci.yml` whole and `Docs` the tree alone.
- What runs is what the change can break; `scripts/ci-scope.mjs` says which, and `Scope` says so in a notice. Skipped is not red.
  - **Pages alone** ([the decision](decisions/2026-12-09-ci-for-pages-alone.md); a page here is Markdown, a picture or a record under `docs/`, or an entry file): `CI` runs the docs’ shapes, the tests that read the pages and the measure; `Tests`, `AI`, `Worlds` and `Multiplayer` show as skipped. It merges once `Scope`, `CI` and `Docs` are green.
  - **Tools alone** (pages, proofs, tests, and the tooling of the docs and the sessions: nothing a browser is served): `CI`, `Tests` and `AI` run; `Worlds`, `Light` and `Multiplayer` show as skipped.
  - **Anything else** (scene and level code, a model, a dependency, the dev server, CI itself) runs everything.
- The branch has `main` merged into it, without conflict.
- The owner did not ask for it to be left open. “Open the pull request and stop” is obeyed: say that it is waiting, and for what.

Then mark it ready if it was a draft, and merge it **with a merge commit** (not a squash, not a rebase), so a revert has one commit to undo. Afterwards `git fetch origin main`; more work starts on a branch cut again from the new `main`.

### A train

When many pull requests are ready at once, the merge captain lands them as one: `node scripts/train.mjs <name> <their numbers, in order>` cuts `claude/merge-train-<name>` from today’s `main` in a worktree of its own, merges each head with a merge commit (git merges, so `.gitattributes` is honoured), moves what they added to a frozen page into files, runs the five checks and opens the train’s pull request. A merge that conflicts stops it: settle it there, commit, and run it again with `--continue`. So does stale wording: a line it puts on a page that `main` once had and has since replaced (a lane’s own merge of `main` kept its older line); put `main`’s line back, commit, `--continue`, or add `--stale-ok` when the older line is meant. The script merges nothing into `main`; the captain does, with a merge commit, once the train’s checks are green.

A check that stays red and cannot be fixed in the session is not merged round. The pull request stays open, and the report says which check and why.

## 8. Hand over

The report at the end is a few lines: what changed, the pull request’s link, the numbers, what is left and where that is written down. If the session ends before the merge, the pull request’s description carries the same, so the next session can pick it up without this one’s memory.

The same report goes on the coordination issue: the lane’s `STATE` comment brought up to date, and a `HANDOVER` comment that links it. A session that sees it may stop (a limit warning, or the owner says so) pushes first, then hands over.

## Taking a change out

“Revert change 12” (the number on the `/changes` page, which shows the words beside every entry) is a change like any other, on a branch from `main`:

```
node scripts/autopilot-revert.mjs 12 --why "<the owner’s reason, in a sentence>"
node scripts/autopilot-check.mjs --routes <the entry’s routes>
```

The script reverts the entry’s merge commit, puts the entry back marked reverted (with its screenshots) and commits. Then the pull request (“Revert change 12: <title>”), the checks and the merge, as above. If it stops on a conflict, it names the later entries that touched the same files: resolve it by hand when the fix is clear (keep the later work, take this one’s out), or else tell the owner which later changes are in the way, and stop.

## What holds this

Each gate runs the same script, `scripts/docs-check.mjs`, so a session meets the same answer wherever it is.

| where | when | what it does |
| --- | --- | --- |
| Claude Code (`.claude/settings.json`, `scripts/hooks/claude.mjs`) | a session starts | prints the session brief, including the phone support rule, lean orientation and `node scripts/coord.mjs`, and puts the git hook in place |
| | before a Bash command | stops raw `#3001` full-comment dumps (`gh issue view 3001 --comments`) in favour of `scripts/coord.mjs`; runs the docs gate before `git push` and refuses `--no-verify` |
| | a turn ends | once a turn, sends the session back when code changed with no page and no line |
| git (`.githooks/pre-push`, put in place by `npm ci` through `scripts/hooks/install.mjs`) | before any push, from any tool | the docs gate on the refs being pushed |
| the `Docs` check (`.github/workflows/docs.yml`) | every pull request, and every edit to its body | the change and its pages, a line added to a page that takes no more, and every page in its shape |
| the `CI` job (`.github/workflows/ci.yml`) | every pull request | every page in its shape (`--tree`), the docs’ tests in `npm test` (or, for pages alone, only the tests that read the pages: `scripts/ci-scope.mjs`), `doc-map` and `doc-paths` in the measure |
| the deploy (`.github/workflows/deploy.yml`) | every push to `main`, before anything is built | the change the push brought and its pages, and every page in its shape; on a failure that deploy stops before the build, and the site stays as it was until a push that passes |

`.claude/settings.json` also carries the permission rules Claude Code sessions start with (`permissions.allow` for normal work; `permissions.deny` blocking unused `NotebookEdit` and accidental reads of multi-megabyte generated files such as `src/data/galaxyAssets.json`, `src/data/bf2017/**`, `package-lock.json` and `.gitignore`), compacts at 160,000 tokens (`autoCompactWindow`) and caps Bash output (`BASH_MAX_OUTPUT_LENGTH`). `.ignore`, `.cursorignore` and `.aiignore` keep search and AI indexing out of `public/`, generated data and historical archives. The gates in this table still refuse: a rule allows a command, it does not pass the docs gate for it.

The repository sets no required check on GitHub (the desktop runner’s pull requests get no checks), so a red `Docs` check does not lock the merge button: the rule above (“every check is green”) is what keeps it shut, and the deploy is what refuses what got past.

## Never

- A push to `main`, a force-push, or a rebase of a branch someone else has seen.
- A merge with a red or a missing check; two pull requests merged as one piece of work.
- A change to code with no page and no `Docs: none` line.
- A push with `--no-verify`, or a hook taken out, to get past the docs gate.
- A key, a token or a password printed or committed.
- Work left only in a container: unpushed commits, or a state posted nowhere but a chat.
- Another session’s open files; a reformat or a rename of lines you are not changing.
