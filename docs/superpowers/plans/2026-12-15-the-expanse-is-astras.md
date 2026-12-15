# The Expanse is Astra's: the plan

Step 2B of Astra's swap. The owner, 2026-12-15: “replace tilakpatells logic for astra for world generation completely”, “its much superior in astra and looks better”, and “The main universe, make sure it's vaster and infinite obviously”. Every generated star, planet and moon the universe map draws comes from Astra (`src/astra/`), the world landed on is `worldOf` of the same address (`src/lib/space/world.js`, the route lane's step 2A), and the map goes on without end. The site's own generator (`src/components/expanse/gen/`) goes, with the tests that tested only it. [The design](../specs/2026-12-14-generated-systems-are-astras-addresses-design.md) (parts 2 and 3) and [the frame](../specs/2026-12-14-the-map-is-the-real-milky-way-design.md) stand.

## What changes, and why it is more than a swap

The site's generator packs 100 to 300 systems into a sector 120,000 map units across, 0.006 parsecs on the frame (`U`, 20,000,000 units a parsec). Astra's stars stand where real stars do: the catalogue's within a few hundred parsecs of the Sun, Astra's field stars 384 to a 40-parsec cell, about 5 parsecs (10⁸ units) apart. So at the true scale a system is an island the size of its heliopause, the space between is empty, and a pilot goes from one to the next by the jump, which is already timed, not flown (`nav.js`'s `HYPER`). About 25 places assume systems lie within a sector of each other (the streaming grid, `expanse/scene/expanse.js`'s `FAR` and `MOST_REACH`, the sky's stars in sector units, nearest-system searches, the roster's `NEAR`, the protocol's `SEC_FAR`); each is restated to what it asks (the system the ship is in, the stars round it, the next one along), never widened blindly.

## The seam

Most of the app reads the generator through `expanse/shared/gen.js` and `expanse/shared/orbits.js` (re-exports), and gets a sector's contents from `fullSector` / `sectorJob` (`{ systems, planets, moons, stations, things, extras, wonders }`) streamed by `createExpanse`. The swap keeps that face where it can: a sector record built from Astra's systems, in the shape the drawers read, so the drawers, the chart and the places change as little as the scale lets them.

## The steps, a pull request each, behind the route lane's switch (off until B3)

### B1. The galaxies go on (done: `claude/real-galaxy-lattice`)

`src/lib/space/galaxyLattice.js`: made galaxies in 10-Mpc cells past and between Astra's catalogue, at the real density; `src/components/universe/unbounded.test.js` holds the map unbounded. Their ids become `g1.<cx>.<cy>.<cz>.<i>` (no colon: Astra's `u1:` splits on it), their systems `u1:g1.<cx>.<cy>.<cz>.<i>:<n>`.

### B2. The map reads Astra

1. **Where things are** (`src/lib/space/starsNear.js`, pure, beside `world.js`): `galaxyAt(pc)` (the catalogue's galaxy a point is in, else the lattice's, registered lazily into Astra's `all` as Astra registers its own x1 to x3, so `system`, `lookup` and the field stars work unchanged); `starsNear(pc, radius)` (the catalogue's stars by a cell index of `hyg.bin`, the field stars of the 40-parsec cells in reach, each by its Astra address and its place in parsecs); the old ids through `addressOf`. Tested against a full read of the catalogue.
2. **A system on the map's law**: an Astra system as the map's row: its star's radius `starRadius(mass)`, each planet's orbit `orbitOf(au)` and radius `bodyRadius(earthRadii)`, its moons `moonOrbitOf`, from `lib/space/milkyway.js`; its id the Astra address. One function, tested on the golden rows' systems.
3. **The sector record from Astra**: `fullSector`'s face (the drawers' fields) built from `starsNear` round a 40-parsec cell; `SECTOR` becomes 40 parsecs (`lib/space/address.js`, and its duplicate in `loadingChart.js`); stations, things and the cast still from the site's seed (`seed.js` stays), keyed by the Astra address and laid inside the systems, not between them.
4. **The scale's readers restated**: streaming (the system the ship is in and the stars in jump reach, not a 3×3×3 grid of sectors), the sky's stars (`sky/stars.js`, `starField.js`: the star field lane's, asked first), nearest-system searches, the roster, the protocol, the chart.

### B3. The switch

Old ids through `astraOfOld` everywhere one is read (links, saves, the roster, the chart; the route lane's `addressOf`); the route lane's switch turned on here; the old generator and the tests that tested only it go (`expanse/gen/**/*.test.js`, `expanse/shared/gen.test.js`, the gen fixtures); the consumers' tests restated to Astra's rows; `links.test.js`'s digests re-taken against Astra, with why; pairs beside `/astra/explorer` at the same address, High and Low.

## What is checked

The five checks on each step. The golden rows (`src/lib/space/astraRows/`) and `unbounded.test.js` stay and pass at every step. The rule that no generated star, planet or moon comes from the site's seed, as a test reading the gen folder's imports. Nothing measured on a graphics chip here.

## Not in this plan

The custom worlds' move to their hosts (on hold); the Maw at Sagittarius A\*; what Astra draws on a world (the route lane's); the rate of time on a shared map (the design's question, real time by default).
