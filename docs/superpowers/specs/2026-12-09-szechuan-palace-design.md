# Szechuan Palace, inside, and the Szechuan sauce rush

## What was asked

The owner, on 2026-12-09: “continue on games on the worlds and making the worlds better and models and stuff better”, after asking for “games and 3d and 2d games throughout the world” that are “Rick and Morty themed”.

It keeps the content line the owner agreed the same day ([the seven lanes’ design](2026-12-09-rm-feel-and-depth-design.md)): the room, its game, its names and its lines are the site’s own; the people in it are the cast’s existing models, and no named character is given a new line. It is that design’s R4 task 6 (“one shop inside”), done here and told to the coordinating session.

## What is missing today

- The town’s five shops are boxes. Their doors are painted on, and none can be gone into ([the worlds’ hand-off](../HANDOFF-worlds.md): “the shops and the cinema have no insides yet”).
- C-137 has two indoor game rooms with a game (the arcade and the house’s Total Rickall). Its town has one 3D game, the Mega Seed rush.
- The Mega Seed was drawn as a gold ball. The pilot’s Mega Seeds are brown, shaggy teardrops (the wiki’s frame from “Pilot”, “take these seeds”).

## The design

### The room

Szechuan Palace’s door, on its shopfront by the window (`town/scene.js` draws it), is a link from the street, as Shoney’s is. Inside is a room in the rooms’ column (`rules.js`’s `AREAS`), 16 m by 12 m at z 994 to 1006, built by `interiors/szechuan.js`:

- red walls over a dark wainscot under a beamed ceiling, and a gold dragon of the site’s own along the east wall;
- paper lanterns, a patterned carpet, a fish tank and two tall vases;
- six round tables, each with its cloth, a lazy Susan and a teapot;
- the counter across the back, with the menu board and the kitchen’s hatch behind it, and at its east end the glass case of sauce, locked, as the town’s words for the shop already say (“in a locked case, with a guard”).

It is drawn in code, as every room is (there is no model of a room).

The guard behind the counter is the cast’s agent, as the town’s are. The diners are the cast’s rigged figures that are no one in particular: two Gromflomites on leave, two police officers, a general and a Secret Service agent, sat at the tables: all kinds C-137 loads already, so the room adds nothing to its download. Each has a line of the site’s own when Morty comes up. They load the first time Morty walks in, not before the street’s first frame; one that won’t load or can’t sit is left out, not drawn in shapes.

The room is one of `scene.js`’s `LAZY` areas: it is built behind the door’s fade the first time, so C-137’s start-up carries none of it. Its data (the room’s bounds, furniture, people, spots, door, task and words) lives in `town/szechuan.js` and is spread into `rules.js`’s lists, as the town’s is, so `rules.js` grows by a few lines.

### The game: the Szechuan sauce rush (3D)

Everyone in the room came in for the sauce.

- Talking to the guard opens the case and starts the rush. A rush is 100 s. Diners at the tables call for sauce one at a time: faster as the clock runs, each with patience that shortens over the rush.
- Morty picks up sauce at the case by walking to it. He carries up to three. He serves a calling table by walking up to it while he has some.
- A table whose patience runs out riots. Three riots lose the rush, and the guard locks the case. Twelve served win it, and tick a thing to do (`sauce`).
- Over a calling table hangs a badge with a sauce packet, and a ring that empties as its patience goes, green to red; a riot flashes it. A table served has a packet set on it for a while.
- The HUD’s meter shows the clock, with the line “Served 4 of 12 · 1 riot · 1:12”. While a rush runs, the map’s marker is the case when Morty has nothing, else the calling table with the least patience left (the room’s `rushGoal`, which the street’s Mega Seed rush also answers now).

The rules are pure and tested in `town/sauce.js`: `newSauce`, `stepSauce(g, { start, at }, dt)` with its events, `sauceReadout`, `sauceGoal`. The room steps them in its `update`, and says what happened as the street’s rush does (`state.emit('note' | 'done')`). A rush can be won again, but pays its task once.

### The Mega Seed

`town/seedsScene.js` turns a brown teardrop with bark’s furrows on a lathe, in place of #1833’s gold ball. The gold shaft over each seed stays, as the game’s marker. Space Mortyball’s Mega Seed is redrawn to match. Both stay code stand-ins: a model of one is asked for only once the coordinating session agrees (the content line’s rule that no two sessions pay for one model).

### The map

The town map lists the rush under Szechuan Palace, with its own mark, a packet (`mapLook.js`’s `WHERE` and `MAP_GAMES`, `mapDraw.js`). The corner map draws the room as the others are drawn.

## Tested, and checked

- `town/sauce.test.js`:
  - a rush starts only when asked;
  - sauce is taken at the counter, up to three;
  - a calling table is served only by someone carrying sauce;
  - patience runs out into a riot;
  - twelve served win and three riots lose;
  - the calls come faster over the rush;
  - a player who fetches and serves the most urgent table wins.
- `town/szechuan.test.js`:
  - the room stands clear of every other area, its furniture inside it;
  - the door’s link and its exit;
  - the guard, the case and every table can be walked to, near enough to serve;
  - a diner sits on each table’s north chair; everyone in the room has a line and a spot.
- In a browser (`scripts/c137-shots.mjs` gains a `szechuan` view):
  - the room;
  - a rush started, sauce taken and served;
  - the meter.

## Not in scope

The other shops’ insides stay in the hand-off’s “Left”. So do new voice lines, which wait for a voices run, and a best time for the rush, which R4 keeps with the arcade’s bests.
