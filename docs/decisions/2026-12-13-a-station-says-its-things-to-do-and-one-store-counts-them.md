# A station says its things to do as rows, one store counts them, and E at a use spot is the station’s own to answer

## Context

The home stations’ insides had nothing to do but read ([the design](../superpowers/specs/2026-12-13-home-stations-lived-in-design.md), part C; [the hand-off](../superpowers/HANDOFF-home-insides.md), lane F2). Six station lanes were about to add three to five things each, at once, and each needed the same four answers: how a thing to do is said, who counts it, who is told, and what E does at a thing that is used rather than read. The ways weighed:

- **Each station’s scene keeps its own tasks and its own save.** No shared file, but six saves, six lists on the HUD, six ways to pay, and nothing a visitor can count across stations.
- **One table of every station’s tasks in one file.** One shape, but every station lane edits the same file.
- **Rows in the station’s own file, counted by one store** (chosen).

Three smaller things were met on the way. E within 13 m of the pad is the way back aboard (`places/dockScene.js`’s `BOARD`), so a board in the bay beside the lobby’s door could never be read. The linter reads any function named `use` as a React hook, so a tool of that name fails every station’s file. And the Terminal page’s shell was written inside the page (`src/pages/Terminal.jsx`), which a world may not import.

## Decision

A station says its things to do as the last property of its own file: `todo(tools)` returns rows (`{ id, name, where, blurb, by, of, need, prize }`; `by` one of read, use, talk, find, win) and stands its use spots with the plan’s `usable` tool. `places/homeDo.js` (pure, tested) is the one place that says the shape, what happening does each row, what is done and what is owed; its one store, `homeDo`, keeps `tp-home-done` and is reported to by anyone (`homeDo.at(station).happen({ by, id })`): the page for an exhibit read and E at a use spot, a station’s scene, a sheet, the visitors. What is paid is kept apart from what is done (`paid` beside `seen`), and `settle` hands over only what is done and not yet paid, so a prize is paid once whoever was listening when the row was finished.

E at a use spot goes to the station’s own scene (`home/<id>Scene.js`’s `use(spot, me)`, with `offers(spot)` for whether the prompt shows), and what the scene says is acted on by the page (`places/HomeDo.jsx`): the spot’s id counted, a line toasted, a sheet opened. A sheet’s body is the station’s too, a component in `home/<id>Sheets.jsx` found by its name, in the counter’s frame (`places/HomeUse.jsx`).

The board hangs on the lobby’s east wall, not in the bay. The tool is `usable`. The shell’s lines and the commands that only read `src/data/` moved to `src/lib/shell.js`, which the page and the Terminal station’s sheet both run.

## Consequences

- A station lane adds things to do without a shared file: rows and spots in its own file, `use` and `offers` in its own scene, a sheet in its own sheets file. `homeDo.test.js` holds every station’s rows to the shape and to spots that exist.
- The scene’s state is the store’s: the Terminal’s breakers are as you left them on another visit, with nothing kept by the scene.
- A prize is one deed in the wallet (`homeDone`, 60 credits and 15 xp, times the row’s `prize`), so the stations cannot drift apart in what a thing is worth.
- A row is done once. A station that wants something done again each visit keeps that itself and does not ask the store.
- The shell on the station’s CRT has the page’s data commands only; the ones that open pages, change the theme or play stay the page’s. A command added to the page’s data set must be added in `src/lib/shell.js` to be in both.
- The map’s page gained a key, L, for the list while you walk a home station. The guide’s page of a station’s keys is still to be written (lane Z).

## Revisit when

- Things to do are wanted in a trader’s (generated) station: the store is keyed by a home station’s id and the rows come from `places/homePlan.js`.
- Another pilot should see what you did, or a row should be done again each visit.
- The lobby gains its directory of the site’s pages (lane S) and the two boards want one wall.
