# A home station is a file of its own on a shared spine, and what its rooms share is built once

## Context

The owner asked for the six home stations’ insides to be made big, unique, lit well, with aliens from the worlds in them and things to do, by several sessions at once ([the design](../superpowers/specs/2026-12-13-home-stations-lived-in-design.md)). As built for the landing bays, all six were one plan in one file: `places/homePlan.js` held every hall’s size and things, `places/homeDress.js` drew them all, and a station was four rooms in a line. Six sessions editing those two files would have met in every pull request, and a station could not have a room the others lacked.

Three things every station would need were in no file at all: people standing about, things to do and a light of a room’s own. Built six times they would be six different things.

The ways open:

- **Leave one plan, add to it.** The least code; every station session in the same two files, and each station still four rooms.
- **A world a station**, its own scene, page and runtime. Each wholly free; the landing’s seal, lift, walk to the screen and way back built six times, and the map no longer warm under it ([a station’s interior runs in the universe page](2026-12-10-a-station-interior-runs-in-the-universe-page.md)).
- **A file a station on the spine the landing built**, with what they share built once.

## Decision

The third. A station says what it is in `src/components/universe/places/home/<id>.js`: its hall, its wings (rooms of its own off the spine, in the rooms library’s format), its things, and later its cast, its things to do and its light. What it draws of its own is `home/<id>Scene.js`, found by its name and fetched with its station. The spine (the bay, the lobby, the hall, the screen room) is the same in all six, so the landing, the walk to the screen and the way back are untouched. The visitors, the things to do and the light are each one system (`places/homeCast.js`, `homeDo.js`, `homeLights.js`, each with a pure, tested half), built before the stations take them up and written so a trader’s station can too.

## Consequences

- Six sessions build six stations with no file between them; a station’s set pieces are in no other station’s download.
- A station can be any size and any number of decks the rooms library can lay, and is still reached, walked and left as before.
- The way to the page is always north through the hall, in every station: a visitor learns it once.
- The shared systems come first, so a station’s second half waits on them; the order is in [the hand-off](../superpowers/HANDOFF-home-insides.md).
- `homePlan.js` and `homeDress.js` stay the one place the spine and the panels are made: a change there is every station’s, and is one session’s at a time.

## Revisit when

A station needs what the spine cannot give (a way to its page that is not north through its hall, or no screen room at all), or the shared systems turn out to fit one station and fight the rest.
