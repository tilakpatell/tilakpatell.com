# The autopilot is retired; its standing rules move to the rules page

## Context

Since 2026-10-05 a Routine on the owner’s account started a Claude Code session every four hours with one instruction, `.claude/skills/autopilot/SKILL.md`: check the budget (`docs/autopilot/budget.json`), take one improvement off `docs/autopilot/backlog.md`, build it, check it in a browser, merge it and log it on `/changes`. By 2026-12-05 the log held five entries, and every other change to the site came from sessions the owner started. On 2026-12-05 the owner asked for “the autopilot thing (one improvement a day)” to be removed. The skill’s step 5 also held the owner’s standing rules, which `CLAUDE.md` and `AGENTS.md` sent every session to read.

## Decision

The autopilot goes: its skill, its readme, backlog and budget under `docs/autopilot/`, and its budget check (`scripts/autopilot-budget.mjs`, with its test). Its Routine is switched off, not deleted (deleting it would delete the sessions it started). The owner’s standing rules move, merged with the design’s list, to “The owner’s standing rules” in `docs/health/RULES.md`, which the entry files already name.

What a visitor sees stays: the ship’s log at `/changes` (`src/data/changes/`, `scripts/autopilot-log.mjs`), and “Revert change N” beside each entry, which `scripts/autopilot-revert.mjs` carries out (`docs/SESSION.md`, “Taking a change out”). `scripts/autopilot-check.mjs` stays too, the browser check every visible change runs; the three keep their names, since the docs and checks name them in many places.

## Consequences

- No change reaches the site unless a session someone started makes it.
- The backlog’s open items are in its history (`git show 381cf365:docs/autopilot/backlog.md`); what is left in an area is its hand-off’s “Left”.
- The `/changes` page, the tour’s stop on it and the to-do list no longer say the site improves itself on a schedule.
- `docs/health/README.md`’s steward (a Routine every eight hours, still to come) had shared the autopilot’s pause switch; it will need its own if it is built.

## Revisit when

- The owner wants a scheduled session again: the design (`docs/superpowers/specs/2026-10-05-autopilot-design.md`, in this repository’s history) is where to start, and the rules page is where its rules now live.
