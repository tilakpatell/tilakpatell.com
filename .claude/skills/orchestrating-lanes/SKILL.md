---
name: orchestrating-lanes
description: Use when an ask is too large for one session (several areas at once, days of work, "run this with managers and builders", "spawn sessions", "orchestrate"), when you were started as an orchestrator, a manager or a builder of a lane, when you are about to start or brief another session, when deciding whether a session or a subagent should do a piece of work, or when a lane's sessions are burning usage (idle builders, polling, repeated full test runs).
---

# Orchestrating lanes: managers and builders

The rule page is `docs/ORCHESTRATING.md`; this is it as steps. Every
session, whatever its role, still keeps `docs/SESSION.md`.

**One change, one session? Stop here.** Do the work yourself under
`docs/SESSION.md`. The split is for work no single session can hold.

## Know your role

| you are | you were started by | you write code? | model and effort |
| --- | --- | --- | --- |
| the orchestrator | the owner | no | the session the owner is in |
| a manager | the orchestrator, with a lane | **never** | most capable model, highest effort |
| a builder | a manager (or the orchestrator on its behalf), with one piece | yes, that piece | coding model, normal effort |

A builder is a **separate session**, never a subagent (the Agent tool):
the owner must be able to open it, and it must outlive your turn.
A subagent is fine for a search or a review whose answer you only read.

## Orchestrator

1. Post a claim on the coordination issue (#3001) naming the lanes.
2. A lane, a manager: `create_session` with the manager's brief (below),
   the most capable model, effort `max`. Desktop environment when the
   lane lives in Houdini, Blender or on the GPU; cloud otherwise.
   Copy the returned session id from the result; never write one from memory.
3. Post the owner's words verbatim, quoted, before acting on them. Add
   no cap, number or limit the owner did not state.
4. Schedule an hourly round (`create_trigger` into your own session). In a
   round: read the `TO THE ORCHESTRATOR ·` comments since the last one,
   `list_sessions(children: true)`, answer, rule, start what was asked
   for, wake what stalled. Then end the turn. Do not poll in between.
5. Rule between lanes in a `DECISION ·` comment; fix your own mistakes in
   a `CORRECTION ·` comment and tell every manager.

## Manager

1. Claim the lane on #3001; the claim says you write no code.
2. Read the lane's hand-off (`docs/superpowers/HANDOFF-<area>.md`), its
   files under `docs/superpowers/left/<area>/`, its designs, and
   “Photoreal” and the scale rule in `docs/health/RULES.md`.
3. Cut the work into pieces a builder can finish in one pull request,
   with no two pieces in the same files.
4. Start a builder a piece that is ready **now**. No quota: do not start
   builders to look busy, and stop one that has nothing to do. If the
   piece must run where you cannot start a session, post
   `TO THE ORCHESTRATOR · start a desktop builder` (or `cloud`) with the
   whole brief.
5. Review what each builder posts (the diff, the pictures, the numbers)
   against the bar. Send back what misses it, with what is wrong.
6. Keep one state comment current: each builder's piece, branch, pull
   request, and whether it is working, waiting or stopped.
7. Between events, end your turn; schedule a check-in if a builder may
   stall. When a builder hands over, ask what it would put in a skill.

## Builder

1. `docs/SESSION.md` from step 1: today's `main`, your own branch (and
   worktree, on a shared machine), `npm ci`, a claim that names your manager.
2. Do the one piece. Draft pull request at the first push; commit and
   push at every green step and at least every 30 minutes.
3. Run the tests of what you touched as you go; the five checks once,
   before you post `PR · ready`. Do not merge: the merge train does.
4. Report to your manager by comment, with the proof (a picture, a
   number, the command). On the desktop, keep the GPU and test rules on #3001.
5. Hand over in a comment when done or stopped: what landed, what is
   left, what you learned that belongs in a skill.

## A brief is whole

The session you start knows nothing but its brief. Give it:

- its role, and for a manager “you write no code; builders are separate sessions”
- the piece, and the files or folder it is in
- the bar: photoreal, to scale on the one ruler, the device rule
- what to read first: `docs/README.md`, the hand-off, the part of the map
- the branch name, and for a builder its manager's session id
- how to report: comments on #3001; `TO THE ORCHESTRATOR ·` to reach the orchestrator
- the owner's words on this lane, verbatim
- the skills to load (`threejs-*`, `desktop-jobs`, `systematic-debugging`, `verification-before-completion`, `using-git-worktrees`)
- Remote Control on, and for a builder: do not merge

## Usage: the short list

- Builders by need; stop idle ones. Managers at highest effort, builders at normal.
- Never `sleep` and re-list. End the turn; be woken by a message, a
  subscribed pull request or a scheduled check-in.
- Read by the map (`docs/README.md`), not the tree.
- Full checks once per pull request; CI does the rest. One `npm test`
  or build at a time on the desktop.
- Review the diff and the proof, not the branch from the top.

## Long work

The issue is the memory: state comment, hand-over, pushed branch. A
session picked up cold starts from those and the lane's hand-off, posts
a new claim saying what it took over, and asks before redoing anything.

## Make the next lane cheaper

When a lane learns a technique it will use again, write it as a skill
under `.claude/skills/<name>/` (use the `writing-skills` skill) in the
pull request of the work that taught it. Fix a skill that was wrong when
you find it so. A change to how the split is run goes in
`docs/ORCHESTRATING.md` and here.

## Mistakes already made once

| mistake | instead |
| --- | --- |
| a manager used subagents as builders | separate sessions, each with a claim |
| the orchestrator capped builders at three a lane | no number the owner did not state |
| a session id written from memory | copy it from the tool's result, or say it is not known yet |
| builders messaged upwards and hung on a permission prompt | upwards is a comment on #3001 |
| a wait loop ran for forty minutes | end the turn and be woken |
| the merge train idled between rounds | it takes the next ready batch, or schedules its own check-in |
