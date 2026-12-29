# Managers and builders

How work that is too large for one session is run: an orchestrator, managers that write no code, and builders that do. The owner asked for it on 2026-12-17 and kept it (“I really like the current split with managers and builders for Claude and usage”); [the decision](decisions/2026-12-17-managers-plan-builders-build.md) says why. A session working alone on one change needs none of this: `SESSION.md` is its whole rule. Every session here, whatever its role, still keeps `SESSION.md`.

In Claude Code the skill `orchestrating-lanes` (`.claude/skills/orchestrating-lanes/SKILL.md`) is this page as steps.

## The three roles

| role | what it is | what it does | what it never does |
| --- | --- | --- | --- |
| **the orchestrator** | one session, the one the owner talks to | splits the ask into lanes, starts a manager a lane, carries the owner’s words to them, rules between lanes, starts sessions a manager cannot start itself, reports to the owner | writes the lanes’ code; adds a limit the owner did not state |
| **a manager** | a session a lane, on the most capable model (Fable, today) at the highest effort | reads the lane’s hand-off and designs, cuts the work into builder-sized pieces, briefs builders, reviews what they push against the bar, keeps the lane’s state comment, asks the orchestrator for what it lacks | writes code, or stands in for a builder with a subagent |
| **a builder** | a session of its own, on the coding model (Opus, today) at normal effort, in a worktree and on a branch of its own | one piece of work from its claim to its pull request: the code, the page, the checks | merges; widens its piece without its manager’s word |

Three things make it hold:

- **A builder is a session, not a subagent.** The owner’s word: “dont make subagents … make it a seperate sessions”. A session has its own context, its own branch, its own claim on the coordination issue, can be watched and steered by the owner through Remote Control, and outlives its manager’s turn. A subagent has none of these.
- **A manager writes no code.** Its context is spent on the lane’s whole picture: what the bar is, what each builder is doing, what is next. A manager that starts editing files has stopped managing.
- **Effort follows the role.** Managers run at the highest effort, because a wrong plan costs every builder under it. Builders run at normal effort; a builder is raised only for a piece that is hard in itself (the Star Destroyer, the merge train), on the owner’s or the orchestrator’s word.

## Where a session runs

| the work | where |
| --- | --- |
| touches Houdini, Blender, the GPU, a bake, a 4K or Ultra proof, a model made on the card | the owner’s desktop |
| code, tests, pages, review, a merge train | the cloud |

A lane is often both: a cloud manager with a desktop builder for the bakes, or the other way about. A manager that cannot start a session where the work must run asks the orchestrator, which can. Every session has Remote Control on, so the owner can open any of them.

On the desktop the sessions share one machine. The rules for it are on the coordination issue (the clean-up and the GPU rule, 2026-12-17): several GPU jobs may run while the card keeps 8 GB free and stays under 85%, the processor under 70% and a fifth of the memory free, three at most, at below-normal priority; the Houdini lane keeps the queue and the lock; one `npm test` or build runs on the machine at a time.

## How they talk

Everything goes through the coordination issue ([#3001](https://github.com/tilakpatell/tilakpatell.com/issues/3001)), in `SESSION.md`’s comments (a claim, the pull requests, a state comment kept current, a hand-over) with these added:

- **Up.** A message for the orchestrator is a comment whose first line begins `TO THE ORCHESTRATOR ·`, then what is asked in a line: a ruling, a session to be started (“start a desktop builder”, with its brief), a blocker. A session-to-session message is used downwards only; upwards it raises a permission prompt nobody is there to answer.
- **Down.** The orchestrator and a manager brief by message, and post what binds more than one session as a comment (`DECISION ·`, `CORRECTION ·`).
- **The owner’s words** are posted as received, in quotation, by whoever received them, before they are acted on. Nobody adds to them: a cap, a number or a limit the owner did not state is not passed on as theirs. When the orchestrator gets this wrong it posts a correction and tells every manager.
- **A claim names its manager**, and a manager’s state comment lists its builders: the piece, the branch, the pull request, and whether the builder is working, waiting or stopped.
- **Session ids are copied, never written from memory.** An id that is not in a tool’s result is not known yet; say so.

## Merging

A builder opens its pull request as a draft at its first push and says `PR · ready` on the issue when the checks are green. Nobody in a lane merges: the merge train does (`SESSION.md`, “A train”, `node scripts/train.mjs`), so thirty ready pull requests land as a few trains and `main` is built a few times, not thirty.

## Saving usage

The split exists to spend the expensive thing, a capable model’s attention, where it changes the result. What keeps it cheap:

- **Builders by need, not by number.** There is no cap, and no quota to fill. A lane has the builders that have a piece to work on now. A builder that is waiting on nothing it can name, or idle between pieces with none coming, is stopped; its branch and its hand-over comment are what the next one starts from.
- **Nothing waits by polling.** A session that has nothing to do until something happens ends its turn and is woken: by a message, by a pull request’s activity it subscribed to, or by a check-in it scheduled. A loop of `sleep` and `list` is usage spent on nothing.
- **A brief is whole.** A builder knows only its brief: the piece, the files, the bar, the hand-off to read, the checks, the branch, the manager it reports to and how. A thin brief is paid for twice, once in the builder’s wandering and once in the redo.
- **Read by grep, not whole pages.** Use `rg -n '<path>' docs/architecture/` for your entry, read only `## Left` and `## Checks` in the hand-off, use `node scripts/coord.mjs --area <area>` for `#3001`, and `grep` the records. `.ignore`, `.cursorignore`, `.aiignore` and `.claude/settings.json`’s `permissions.deny` keep multi-megabyte data and archives out of search and reads. No session reads the site.
- **The checks run once.** A builder runs targeted tests (`npx vitest run <file>`) as it works, `npm run test:quiet` or the five checks once before `PR · ready`, and leaves the rest to CI. Nobody runs the full suite to see whether anything changed.
- **A manager reviews the diff and the proof**, the pictures and the numbers a builder posts, not the whole branch again.
- **A context is kept short.** Every turn pays for the whole conversation again, so a long one is the largest cost there is. `.claude/settings.json` compacts a session at 160,000 tokens (`autoCompactWindow`, and `CLAUDE_CODE_AUTO_COMPACT_WINDOW` for a session started without the file’s other keys — staying below the 200,000-token long-context step) and caps Bash output (`BASH_MAX_OUTPUT_LENGTH`). A session nearing that posts its STATE first, so nothing rests on what a summary keeps. An idle cloud session also holds one of the account’s places for open sessions: a builder that is pushed and waiting is closed, not kept.
- **The orchestrator makes its round hourly**, by a scheduled check-in, and otherwise only when a `TO THE ORCHESTRATOR ·` comment or the owner calls it.

## Work that outlasts a session

A lane runs for days; no session does. What carries it:

- **The issue is the memory.** A state comment, edited in place, says what the lane holds now; a hand-over says what the next session needs. A session that died at any minute is picked up from these and its branch.
- **Pushed often.** A commit and a push at every green step and at least every 30 minutes (`SESSION.md`, step 3). Work that is only in a container or a worktree is not done.
- **The hand-off is the lane’s page.** `docs/superpowers/HANDOFF-<area>.md` holds what is left; a builder takes its line out as its piece lands and writes its record (`DOCUMENTING.md`).
- **A manager that is replaced** starts from the hand-off, the state comment and the list of its builders, and says so in a new claim. A new orchestrator starts from the orchestrator’s claims and decisions on the issue, lists the sessions it can see, and asks each manager for its state.
- **Check-ins are scheduled, not remembered.** A manager schedules its next look at a builder; the orchestrator its round.

## The bar every lane keeps

The split changes who does the work, not what the work is held to:

- **Photoreal.** `health/STANDING-RULES.md`, “Photoreal”, and `health/GRAPHICS.md`. A manager sends back a picture that reads as a game from the 2000s.
- **To scale.** Sizes are true on one ruler and only distance is compressed (`health/STANDING-RULES.md`; the audit, `docs/superpowers/evidence/real-galaxy/2026-12-16-size-audit.md`). Whatever a lane generates (a model, a terrain, a hull, a hangar) is sized from the ruler before it is placed, and a brief says so.
- **The device rule, the size and layer rules, the docs gate**: as for any session.

## Getting better at it: skills

A lane learns things no page holds yet: how a bake is set up, what makes a Houdini export load, which brief got a good hull first time. That is written down where the next session will be handed it without asking — while keeping `.claude/skills/` lean so every turn’s system prompt stays small:

- **Only repo-specific techniques become skills**, under `.claude/skills/<name>/`, with a single-sentence description. Generic third-party packs are not committed, because every active skill’s description is billed on every turn ([the decision](decisions/2026-12-28-lean-ai-context-and-orientation.md)).
- **A skill that was wrong or thin is fixed** by the session that found it so, in its own pull request, not worked round.
- **A manager names only the repo’s skills that fit** (`desktop-jobs`, `measuring-a-built-place`, `orchestrating-lanes`, `porting-a-home-station`, `using-characters`), and asks, as a builder hands over, what repo-specific recipe is worth adding.
- **What changed in how the split itself is run** is changed here and in `orchestrating-lanes`, with a decision when it is a choice.

## What holds this

Nothing mechanical holds the roles: a manager can open an editor. What holds them is the brief each session is started with, this page, the skill, and the issue, where a manager’s claim says it writes no code and every builder’s claim names its manager. `SESSION.md`’s gates hold the rest, for every session alike.
