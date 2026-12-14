# The home system is the Solar System: the plan

> The owner approved the placement table and its defaults on 2026-12-14 (“Yes I approve everything”, relayed by the orchestrating session). A session carrying this out reads `docs/superpowers/specs/2026-12-14-the-map-is-the-real-milky-way-design.md`, part 3, first. The custom worlds’ own pictures stay on hold; Earth is the `travel` world, moved, not redrawn.

**Goal:** Earth at the middle of the stations’ ring, the Sun where the design’s law puts it (150,000 units off, 1,437 in radius), the Moon beside Earth, and nothing in the home sky bigger than it is.

**Why it is in steps:** today “home” and “the home sun” are one point, the map’s origin, and the code says so in two ways: by reading `SUN.at`, and by measuring from the origin without naming it. An audit of `src/components/universe/` on 2026-12-14 found about forty files and a hundred tests that hold one or the other. Moving the Sun before the two are told apart would break all of them at once. So the first step changes no behaviour at all.

## What the audit found

Two facts decide the order:

- **The Sun’s light stops at 54,000.** `lighting.js`’s home star has `reach: 9000 * SPREAD`, faded out by 81,000. A sun 150,000 away lights nothing at the origin: `litBy` returns null there, so the stations and Earth would have no star, no day side and no orbit.
- **A new ship starts from the Sun.** `ship.js`’s `STARTS` are measured from `SUN.at` at `HOME_RADIUS + 1.5`, which is inside a sun of 1,437 and, at 150,000, past `EDGE`.

Where “home” is the origin without saying so (each reads `Math.hypot(x, z)` or a literal `[0, 0, 0]`): `deep.js`’s `nearestPlace` and `DEEP`; `ship.js`’s `homeAt`, `ceilingAt`, `parkAt` and `HOME_EDGE`; `scene.js`’s map pose and its `sunLight` (a point light never placed, so at the origin); `wonderTags.js` and `deepspace.js`’s names; `traffic.js`’s `HOME`; `regions.js`’s hub; `nav.js`’s home view; `chart/marks.js` and `chart/groups.js`; `loadingWhere.js` and `loadingChart.js`; `flight.js`’s overview; `lanes.js`; `arrival/firstMinute.js`; `expanse/gen/keepOuts.js`; `homeLanding.js`; `planets.js`’s gate; `places/home/contact.js`; `stationOrbits.js`; and the belt, whose rocks are laid about the origin with no centre at all (`belt.js`, `beltNodes.js`, `beltCells.js`, `beltDetail.js`, `rockHits.js`’s `toBelt` and `nearRing`, `MiniMap.jsx`).

Where “the Sun” is read as `SUN.at` and `SUN.r`, and so follows it when it moves: `sun.js` and `sunNodes.js`, `landmarks.js`, `farStars.js`’s station hand-over, `aim.js`, `poses.js`, `arrival/parks.js`, `regions.js`’s keep-out, `lighting.js` and `deep.js`’s star rows, `ship.js`’s solids, `chart/marks.js`’s sun mark, and `systems.js`, where a station’s ring is centred on its star’s place: the stations go round `SUN.at` today, which is why they must be given Earth as their centre and not left to follow the Sun out.

The far plane is 45,000 (`scene.js`). `landmarks.js` hands a star from the sky to the scene at 40 of its radii; at 1,437 that is 57,480, past the far plane, the case its `HOLE_REAL_MOST` already answers for the Maw.

## The steps, a pull request each

### 1. Home is named, and nothing moves

The design keeps the map’s origin at the middle of the stations’ ring for good, so a reader that measures home from the origin is right today and stays right: the first list above is left as it is, and nothing is renamed for its own sake. What changes is the smaller set that means one of the two and follows the other.

- `layout.js` gains `HOME_AT` (the middle of the ring, `[0, 0, 0]`) beside `SUN`, and `BELT.at` (what the belt goes round: the Sun’s place).
- Means home, follows the Sun: `systems.js`’s ring for a station (centred on its star’s place: it becomes `HOME_AT`); `ship.js`’s `STARTS`; `farStars.js`’s station hand-over; `aim.js`’s `home` goal.
- Means the Sun, sits at the origin unsaid: `scene.js`’s `sunLight`; the belt’s rocks and its helpers (`belt.js`, `beltNodes.js`, `beltCells.js`, `beltDetail.js`, `rockHits.js`); the chart’s belt ring and the mini-map’s.
- No number changes. Every test passes unchanged; new tests hold that a station’s ring is home’s and that a ring’s helpers follow its middle.
- Files in other lanes’ open pull requests are left for their owners or done after they land: `ship.js` and `scene.js` (the Vader lane’s 2481), `belt.js`, `beltNodes.js`, `sun.js`, `sunNodes.js`, `stationOrbits.js` (the sun and belt lane), `poses.js` (the picture lane), `farStars.js` (the star field lane). The first pull request of this step takes what is free: `layout.js`, `systems.js`, `chart/marks.js`, `rockHits.js`.

### 2. Earth home, the Sun out, the Moon

Needs `src/lib/space/milkyway.js` on `main` (pull request 2495).

- `travel` is laid at `HOME_AT` and held there (`systems.js`’s `HELD`), lit by the Sun. The stations’ ring is stated in Earth radii (`RING_OUT` 3.3 of 86: the same 286) and goes round Earth: `systems.js`’s centre for a station is its world, not its star.
- `SUN.at` is `orbitOf(1)` from `HOME_AT` toward where the Sun is on the day (the JPL elements; until Astra’s vendored copy is in, a fixed bearing), `SUN.r` is `starRadius(1)`.
- The Sun’s light reaches its whole system: `lighting.js`’s reach is the heliopause’s (`orbitOf(120)`), and its fullness is restated so the stations are lit as brightly as today at 150,000 (the square law from Earth’s orbit, with `homeRing.test.js`’s `lit_same` rewritten to it).
- A new ship starts from home: `STARTS`, `HOME_EDGE`, the arrival’s parks and the first minute are measured from `HOME_AT`. The ceiling over home stays over home.
- The Moon: a body of `bodyRadius(0.2727)` at `moonOrbitOf(86, 60.3)` from Earth, drawn by the planets’ code with the NASA maps lane’s Moon maps (`public/textures/solar/`), not drawn until they are in.
- The Sun far off: on the sky shell at its true angle until it is inside the far plane, by the picture lane’s `landmarks.js` (its step of the scale study), capped as the Maw is.
- The belt: until step 3 it is not drawn round Earth. It goes with the Sun (`BELT.at`), which puts it 150,000 from the stations at its old width: wrong, and one step long; said in the pull request.
- Tests rewritten to the new truth, each as strong: `scale.test.js` (a station against the ship stays; “the sun under the ceiling” becomes “the Sun is the law’s size and no ship’s ceiling is asked of it”), `homeRing.test.js` (clear of Earth’s air and inside the Moon, in place of clear of the corona), `layout.test.js`, `ship.test.js`’s starts and the trip home, `nav.test.js`’s home view, `worldRings.test.js`, `systems.test.js` (the stations round Earth, Earth round the Sun and held), `lighting.test.js`, `deep.test.js`, `starHeat.test.js`, `aim.test.js`, `regions.test.js`, `arrival/parks.test.js`, `flight.test.js`, the loading chart’s and the chart’s. `proofs/Proofs/HomeRing.lean` changes its theorems with them; `Home.lean`’s (a system grown about its sun) stay true of the ring grown about Earth and are restated so.
- Pairs: home looking out (the Sun a half-degree disc, no foreign discs), the same on Low, Earth from a station.

### 3. The other planets and the belts

- `layout.js` exports the table (Mercury to Neptune, their radii and orbits from the law, their places from the elements); the planets’ code draws those that have measured maps.
- The home belt becomes the main belt (`BELT.at` the Sun, 240,700 to 301,400), the rim the Kuiper belt; the gate goes to the heliopause and the Vault beyond the Moon. `expanse/gen/keepOuts.js` keeps generated systems off the whole of it.
- Pairs: Mars and Jupiter from home (points), and from beside each (discs).

## What is checked

The five checks and `lake build` on each step; `node scripts/autopilot-check.mjs --routes /universe`; the pairs under `docs/superpowers/evidence/real-galaxy/`. Nothing is measured on a graphics chip in these containers.

## Not in this plan

The custom worlds’ move to their hosts and the Maw’s (the design’s later steps); what is drawn on any world; the star field; the nav map’s levels.
