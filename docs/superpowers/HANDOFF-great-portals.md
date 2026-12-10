# Hand-off: the great portals

The Star Wars gate and the Curve Rift, the universe map’s two doors into the universes inside it (the galaxy at `/galaxy`, the Central Finite Curve at `/curve`), and the gate home and Rick’s portal home back out: the beam’s and the Rift’s pull, the framing shot as the ship goes in, the crossings that play each way through, and the portals’ own life on the map (their surges, lightning and spill). Since 2026-12-10 each way through plays a crossing of its own on the jump’s overlay (`src/components/hyperspace3d/crossing.js` and its kin), filmed end to end in software GL; the map’s part is the architecture entries for `src/components/universe/pull.js`, `portalShot.js` and `src/components/hyperspace3d/` (`docs/architecture/universe-flight.md`, `docs/architecture/shell.md`).

## The designs

- [`superpowers/specs/2026-12-09-portal-crossings-design.md`](specs/2026-12-09-portal-crossings-design.md): the pull, the shot and the ride through the two great portals.
- [`superpowers/specs/2026-12-03-the-gate-home-design.md`](specs/2026-12-03-the-gate-home-design.md): the galaxy’s gate home.
- [`superpowers/specs/2026-12-09-the-curve-its-own-universe-design.md`](specs/2026-12-09-the-curve-its-own-universe-design.md): the Curve a universe of its own, the Rift its way in.
- [`decisions/2026-12-09-the-great-portals-pick-their-crossing.md`](../decisions/2026-12-09-the-great-portals-pick-their-crossing.md): each great portal picks its crossing and the ship rides it.
- [`decisions/2026-12-10-the-great-portals-play-their-own-crossings.md`](../decisions/2026-12-10-the-great-portals-play-their-own-crossings.md): the four crossings in place of hyperspace, the ship lit as the map lights it, ships coming out the other way.

## Landed

What has landed here is recorded in [`landed/great-portals.md`](landed/great-portals.md), an entry a change, the newest at its end: search it for a file or a name rather than read it whole; what landed before this lane had a record is in [`landed/universe.md`](landed/universe.md). A session that lands work here moves its line from “Left” to the end of that record, in the same pull request.

## Left

- **The crossings on a real chip** (2026-12-10, [the record](landed/great-portals.md)). All four were filmed in software GL at 960 × 540 only: watch them on a real chip and a supported tablet, at each tier. The mouth’s match at the hand-over (`crossing.js`’s `MOUTH`) was measured at 16:9; on an upright tablet the eye is scaled by the aspect, not measured. The map’s portals or its shot changing size means measuring `MOUTH` again (a frame at the join beside the map’s last).
- **A crossing nothing framed** (2026-12-10). The gate flown into without the beam’s lock, and the gate home asked for from the galaxy’s menu or map, play from their start, the portal opening in the middle of the screen while the page under it holds still (the galaxy frozen as it leaves, `pages/Galaxy.jsx`’s `frozen`). Flown into, both ways home join (the galaxy’s at 0.6; the Curve’s where it hands its portal over, an affine fit of the disc in perspective, close for a disc that faces the camera).
- **What the films showed** (2026-12-10). Into the Rift, the map’s camera still turns round the Rift for about a third of a second after the jump fires, so its portal drifts and grows under the crossing’s opening mouth: holding the shot still from the jump (`universe/portalShot.js`, or the scene’s hand-over in `universe/scene.js`, which other branches own today) would end it. The Star Destroyer’s underside takes the map’s blue fill. The ride ship comes from where the page’s ship is, but not yet at its bank: it turns to its own as it goes.
- **The portals that never freeze, what’s left** (2026-12-08, `claude/nice-pascal-vpg8xe`; [the record](landed/universe.md)). The owner: the portal to the Rick and Morty sector and the gate to the galaxy “sometimes just stops animating … make it so it spins and does more events”. Seen in software GL only, on the low tier at the floor: look at a surge and the lightning on a real chip, where a strike (0.18 s) is not missed between frames. The frames kept for a portal on screen at the floor were not measured on their own: headless, something else always kept the map awake. Left: the gate’s surge spits no ship out (its lanes keep their own times), and the way home by the Citadel has no spill of its own.

## Checks

- `npx vitest run src/components/hyperspace3d src/components/jumps src/components/curve src/lib/jumpShip.test.js`: the crossings’ numbers (`crossing.test.js`: the mouth from the shot to past every corner, its eye into the middle, the chase, the traffic past the camera and clear of the ship), their scene, pictures and ships, the ride ship, the jump’s looks.
- `npx vitest run src/components/universe/portalShot.test.js src/components/universe/pull.test.js src/components/universe/portals.test.js`: the shot, the pull and the portals on the map.
- `cd proofs && lake build` (`proofs/Proofs/Crossing.lean`, `PortalShot.lean`): the pull only grows from the shot’s mouth to past the corners, the eye only comes nearer the middle, the chase only comes nearer, a ship of the traffic comes on at one speed and past the camera.
- In a browser, on the dev server: `window.__universeDebug.teleport(x, y, z, heading)` just outside the Maelstrom’s beam or the Rift’s reach, nose on, W held: the pull takes the ship in and the crossing plays; on `/galaxy`, the ship put before `__galaxyDebug.state.gate`; on `/curve`, `__CURVE__.home()`.

## The owner’s rules

- 2026-12-08: the portal to the Rick and Morty sector and the gate to the galaxy “sometimes just stops animating … make it so it spins and does more events”.
- 2026-12-10: “The portal animation isnt that good for star wars galaxy and rick and morty. It does the hyperspace animation instead of the poratl sucking us thrtough and then having a really nice animation”; a crossing unique to each way in and out.
- 2026-12-10: “the ship going through should be in the same art style as the universe if that makes sense it shouldnt look different and forced and it should be seamless”.
- 2026-12-10: “when in the portal the star destoryers exit and ships come out of it and same with rick and morty”.
