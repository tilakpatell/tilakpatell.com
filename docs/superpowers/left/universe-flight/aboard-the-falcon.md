# Aboard the Falcon, what's left

2026-12-15, [the decision](../../../decisions/2026-12-15-the-falcon-is-walked-at-its-true-size.md), `src/components/universe/aboard/`. Seen only in software GL, on High, on Low and on a touch tablet:

- Fold it into the decks' path ([the decision](../../../decisions/2026-12-14-a-ships-decks-are-a-station-the-dock-walks.md)): give the dock a boarding at a spot with no lift and a builder per ship. Then the Falcon becomes a row of `DECKS`, `falconWalk.js` and `walkRoute.js` go, and `falcon.js` and `falconBuild.js` move over as they are.
- Walk it on a real chip and on a tablet. Set `falconWalk.js`'s `EXPOSE` from what a chip shows.
- The cockpit's tunnel is a box with arched frames, not yet the films' round tube. The ring's corners are cut on the straight.
- From the wells the guns are not yet fired: the gunner's station is `ride/`'s, so wire E at a well's seat to it.
- The ramp stays sealed in space. Walking down it waits for a Falcon walked on the ground (see the decision on a ship's decks walked by the dock).
- The engineering bay aft isn't laid out yet.
- The page's on-foot hint strip still says the station walk's words ("E at the ship, back in").
- Once the ships lane's table of true hull sizes lands, `falcon.js`'s `HULL` reads from it.
- While you're aboard nothing flies the ship, so a fight that finds you there carries on outside. Decide whether a hit calls you back to the seat.
