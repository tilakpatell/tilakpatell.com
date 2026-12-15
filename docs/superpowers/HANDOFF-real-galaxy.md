# Hand-off: the real galaxy

The universe map is becoming the real Milky Way: the home things round our Solar System, each hand-made world in the place of a similar real planet, generated planets on catalogue stars nobody knows, and nothing sized up to be seen. Today the design is written and the frame and the table of places are in the code (`src/lib/space/milkyway.js`, `src/components/universe/realPlaces.js`), pure and tested; nothing on the map has moved yet, and nothing drawn has changed.

## The designs

- `docs/superpowers/specs/2026-12-14-the-map-is-the-real-milky-way-design.md`: the frame, the law inside a system, the home system, the placement table, the Maw, the generated hosts, what `scale.js` becomes, the nav and the jump, the levels, the files by lane, the order of pull requests and the questions for the owner with the default each is built to.
- `docs/decisions/2026-12-14-the-universe-is-photoreal.md`: Astra is the baseline, and a weak machine gets the same picture with less.
- `docs/superpowers/specs/2026-10-07-universe-scale-hyperlanes-design.md` and `2026-10-08-universe-vastness-design.md`: the spread and the sizes this lane retires.

## Landed

What has landed here is recorded in [`landed/universe.md`](landed/), an entry a change, the newest at its end: search it for a file or a name rather than read it whole. A session that lands work here moves its line from “Left” to the end of that record, in the same pull request.

## Left

In this order, a pull request each. A file in another lane is asked for before it is touched. The custom worlds are on hold (the owner, 2026-12-14: “Dont do custom planets yet”): they are placed in the table and nothing drawn on them changes until he says.

- **Finding** (the scale study’s step 5): a 3 px tick at the true spot when a target is too faint to see, a sun’s name listing its worlds, bracket markers with a name and a distance on one key and one touch button (Route, All, Off), fading once the body passes 24 px. In `scene.js`’s tags, `wonderTags.js` and the HUD kit; `aim.js` unchanged. The law of how big and bright a far body is drawn is the star field lane’s (`src/lib/space/apparent.js`); the suns, `landmarks.js` and the Maw far off are the picture lane’s. Pairs: the markers on and off. Touch on a tablet.
- **Astra’s generator, ported**: the four kinds of address (a catalogue star, an archive host, a field star of a 40-parsec cell, a numbered system) made by Astra’s own code under `src/lib/space/astra/`, read from the catalogue bundled with the explorer, tested against the pinned build; then (the old ids’ map onto numbered systems is `src/lib/space/oldIds.js`) the cell index, and the generator’s swap with `SECTOR` at 40 parsecs and the fingerprint re-taken. The second design of this lane says how.
- **The home system.** Earth (`travel`) home as the middle of the ring; the stations’ ring restated in Earth radii (`layout.js`’s `RING_OUT`, `proofs/Proofs/HomeRing.lean`); the Sun at `orbitOf(1)` and `starRadius(1)`, the Moon at `moonOrbitOf`; the planets’ places from the JPL elements. Waits for the owner’s answers to the first design’s questions. Pairs: home looking out, and on Low.
- **The other planets as bodies**, the main belt, the Kuiper belt, the gate at the heliopause, the Vault beyond the Moon. The bodies are drawn by the planets lanes from this lane’s table; the belt by the sun and belt lane.
- **The custom worlds to their hosts** (on hold): `neighbourhoods.js` becomes `realPlaces.js`’s rows through `mapOf(placeOf(id), SUN.at)`; a landmark sun becomes its world’s host (`HOST_OF`); `SPREAD`, `WORLD_SCALE` and `STAR_SCALE` retire. The star field lane takes `U` into `sky/catalogFrame.js` and the heart to 8,178 pc.
- **The Maw at Sagittarius A\***: `deep.js`’s `mawAt` stops roaming, its shadow is `holeShadow(REAL.maw.mass)`, `HOLE_SCALE` retires. Pairs: far and near.
- **The nav map’s levels and the jump’s length** (`jumpSeconds`). Pairs: the nav map.
- **Saves and the protocol** by place and offset; the Curve’s pocket out of the galaxy’s drawn space.
- **The questions for the owner**, each built to its default: a law or true proportions inside a system; the stations’ size against Earth; which hole the Maw is; the stations round Earth or the Sun; the home belt as the main belt; famous hosts for custom worlds; the gate at the heliopause; the Curve’s pocket leaving the galaxy; an old save’s generated world becoming Astra’s; the rate of time on a shared map.

## Checks

- `npx vitest run src/lib/space/milkyway.test.js src/components/universe/realPlaces.test.js`: the frame against the IAU’s directions, the law and its inverse, the Solar System’s drawn sizes, what could be seen from where, the jump; every place on the map has a real place, the rows agree with Kepler’s third law, no two systems meet.
- `cd proofs && lake build`: `SystemLaw.lean` with the rest, no warning.
- In a browser on each picture change: `node scripts/autopilot-check.mjs --routes /universe`, the pairs committed to the lane’s evidence folder (`real-galaxy`) looked at. No frame time is measured on a graphics chip in these containers.

## The owner’s rules

- 2026-12-14: “I dont like how tilakaptell.com we can see our cusotm planets and maw in the distance and thye are scaled so bad. I want it realsitic.”
- 2026-12-14: “Like astra make it so we are using actual real NASA milky way galaxy and generated planets are ones that we dont really know or care about in our real galaxy and then so its realsitic and then if they generate more we can make it up. For custom planets choose a system and just replace a similar planet (does that make sense)? Put the home system things around our solar system earth etc”.
- Photoreal, and the same galaxy on a weak machine (`docs/health/RULES.md`).
