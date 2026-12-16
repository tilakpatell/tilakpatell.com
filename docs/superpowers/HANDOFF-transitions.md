# Hand-off: transitions

Everything a player sees between places: hyperspace's tunnel (`src/components/hyperspace3d/`), the great portals' crossings, the jump in and out, and a ship's first moment on screen. Today the ship riding a tunnel is the page's own, with its engines' bank. A ship is never seen as its stand-in in a ride, in the galaxy or in the planet flight. A world under a whole cover renders every fourth beat. The boost's blur keeps the ship still. The crossings' stalls are measured but not yet fixed.

## The designs

- `docs/decisions/2026-12-10-a-crossing-is-one-cutscene.md`: the ship through a crossing is the page's own.
- `docs/decisions/2026-12-13-a-covered-world-draws-at-a-slower-beat.md`: a world under a whole cover draws every fourth beat. Its 2026-12-16 sequel (on #2969) extends it to the worlds that step in their draw and to the crossings.
- `docs/architecture/front-door.md` (`hyperspace3d/`), `docs/architecture/engines.md` (the bank), `docs/architecture/universe-flight.md` (the boost's look).

## Landed

What has landed here is recorded in [`landed/transitions/`](landed/transitions/), a file an entry: search it for a file or a name rather than read it whole. A session that lands work here takes its line out of “Left” and adds its entry there as a new file (`node scripts/docs-entries.mjs new landed transitions "<its name>"`), in the same pull request.

## Left

- Read [`left/transitions/`](left/transitions/): the tunnels' stalls (most wanted), a ship's stand-in seen first (the fleet, a frame test), the same ship in a tunnel (the cruiser and the RV).
- A new line is a file of its own, `left/transitions/<slug>.md` (`node scripts/docs-entries.mjs new left transitions "<what is left>"`), not a line added here.

## Checks

- `node scripts/crossings-check.mjs --url http://127.0.0.1:5199 --quality low --ship xwing --only jump,gate --out <dir>`: the map's jump arrives, and the gate takes the visitor's own ship into the galaxy. Frames every ten seconds.
- `node scripts/tunnel-cost.mjs jump|gate <quality> <ship>` (on #2969): the draw calls a frame on the page and on the overlay through a jump, and the worst frames with the page's address. Counts in software GL; real frame times need the owner's desktop.
- `npx vitest run src/components/hyperspace3d`: `rideEngines.test.js` holds the ride ship to the page's bank, and to nothing while it is veiled.

## The owner’s rules

- 2026-12-16: “the animation tunnels are laggy and need the same effects like why is the exhuast fore ships different? Also the underlying ship loads before the actual ship loads.”
- 2026-12-16: “The acceleration effect is making the bqack of the ships weird as its the effect or something.”
- 2026-12-16: “I dont like the gate the old gate was good just fix perforamnce and hyperspace and the ship issues.”
