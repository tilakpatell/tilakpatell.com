# Hand-off: <the area>

A paragraph: what the area is, and the state it is in today.

## The designs

- The specs, plans, decisions and research the area rests on, each by its path, with a clause saying what it holds.

## Landed

What has landed here is recorded in [`landed/<area>/`](landed/), a file an entry (the entries to 2026-12-14 in `landed/<area>.md`, which takes no more): search it for a file or a name rather than read it whole. A session that lands work here takes its line out of “Left” and adds its entry there as a new file (`node scripts/docs-entries.mjs new landed <area> "<its name>"`), in the same pull request.

## Left

- What is not done, most wanted first, each with enough said for a session to start on it.
- A new line is a file of its own, `left/<area>/<slug>.md` (`node scripts/docs-entries.mjs new left <area> "<what is left>"`), not a line added here: read the folder with this section.

## Checks

- The commands that show the area still works, and what each one proves.

## The owner’s rules

- What the owner has said about this area, in their words, dated.
