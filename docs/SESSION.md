# A session, from its start to its merge

What every session does, whoever runs it: Claude Code on the web or on a machine, Codex, or any other agent, and a person too. Work reaches `main` one way, as a pull request that is green and then merged, with the change written down in it. The steps are in order; a step that does not apply is skipped, never reordered.

A scheduled run of the autopilot follows its own skill (`.claude/skills/autopilot/SKILL.md`), which is this page made specific to one improvement a run. Where the two differ, the skill wins for that run.

## 1. Start

```bash
git fetch origin main
git checkout -b <branch> origin/main      # or the branch your harness named: use that one and no other
npm ci
```

- **The branch.** If the harness names a branch (Claude Code on the web does), work on it. Otherwise `claude/<slug>`, `codex/<slug>` or `<tool>/<slug>`, cut from `origin/main` today, not from a checkout of last week. Nothing is committed on `main` itself; the two exceptions are the autopilot’s, and its skill names them.
- **Your own checkout.** A worktree or a clone of your own, never the folder another session is working in.
- **Continuing a branch or a pull request?** Check it out and `git merge origin/main`. Merge, never rebase: the repository keeps merge commits and nobody force-pushes.

## 2. Orient, before any code

1. `docs/README.md`: the map of the docs.
2. The part you will change: its entry in `docs/architecture.md`, then its hand-off (`docs/superpowers/HANDOFF-*.md`), then the design the entry links.
3. `docs/health/RULES.md`: what may import what, sizes, tests, the UI.
4. `git log --oneline -15 origin/main`, and the open pull requests with the files each one changes. Those files are another session’s: leave them alone unless the pull request is yours.

When a doc and the code disagree, the code is right and the doc is fixed in this session’s pull request.

## 3. Work

- One piece of work a pull request. A second idea is a line in the hand-off’s “Left” or the backlog (`docs/autopilot/backlog.md`), not a second change in the same branch.
- The standing rules: `docs/health/RULES.md`, and step 5 of the autopilot’s skill (the owner’s rules for anything drawn, loaded or said).
- A rule or any pure logic gets its test first, beside the file.
- A new dependency gets its page under `docs/stack/` before its first import.

## 4. Write it down

Every change leaves its page, in the same pull request as the code. `docs/DOCUMENTING.md` says which page a change writes and the shape each page keeps. In short:

| the change | the page |
| --- | --- |
| how a part works, where it lives, a save, a dev hook, a check | its entry in `docs/architecture.md` |
| a new folder under `src/` | a new entry there (the measure fails without one) |
| a choice between ways | a new entry in `docs/decisions/` |
| work finished, or left unfinished, in an area | the area’s hand-off: “Landed” and “Left” |
| a dependency added, upgraded or dropped | its page in `docs/stack/` |
| a rule every session must keep | `docs/health/RULES.md` |

A change that alters nothing a page describes says so in one line of the pull request: `Docs: none, <why>`.

## 5. Check

```bash
npm run lint
npm test
npm run build
node scripts/health.mjs --check --skip build
node scripts/docs-check.mjs
```

All five green, here, before the push. Anything a visitor sees is also looked at in a browser (`node scripts/autopilot-check.mjs --routes <the routes touched>`, or the area’s own check script, named in its architecture entry). A red check is fixed; a test is never skipped, quietened or deleted to get green.

## 6. Open the pull request

1. Commit: a plain sentence saying what changed; the body says why, and the numbers where something was measured. No model’s name in a commit, a pull request or a comment in the code.
2. `git push -u origin <branch>`.
3. Open the pull request to `main` with the template’s four headings filled in (`.github/pull_request_template.md`): what changed, why, the checks that ran, the docs. Open it at once, even as a draft, so other sessions can see which files are taken.

## 7. Merge

A pull request is merged by the session that opened it, once all of this holds:

- The work is whole. Nothing half-done reaches `main`.
- Every check is green: `CI`, `AI`, `Docs` and the three `Worlds`. `Multiplayer` is evidence, not a gate: a red run is read, then fixed or explained in the pull request.
- The branch has `main` merged into it, without conflict.
- The owner did not ask for it to be left open. “Open the pull request and stop” is obeyed: say that it is waiting, and for what.

Then mark it ready if it was a draft, and merge it **with a merge commit** (not a squash, not a rebase), so a revert has one commit to undo. Afterwards `git fetch origin main`; more work starts on a branch cut again from the new `main`.

A check that stays red and cannot be fixed in the session is not merged round. The pull request stays open, and the report says which check and why.

## 8. Hand over

The report at the end is a few lines: what changed, the pull request’s link, the numbers, what is left and where that is written down. If the session ends before the merge, the pull request’s description carries the same, so the next session can pick it up without this one’s memory.

## Never

- A push to `main`, a force-push, or a rebase of a branch someone else has seen.
- A merge with a red or a missing check; two pull requests merged as one piece of work.
- A change to code with no page and no `Docs: none` line.
- A key, a token or a password printed or committed.
- Another session’s open files; a reformat or a rename of lines you are not changing.
