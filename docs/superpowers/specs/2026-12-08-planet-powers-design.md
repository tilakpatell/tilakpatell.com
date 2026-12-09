# Planet powers and space physics: the generated worlds can be hit, moved and broken

## What was asked

The owner, 2026-12-08: “Make it so our really powerful weapons and stuff for every character in the universe can also affect the generated planets like a planet vaporiser or planet magnet or something and there is a proper fully animated amazing effect for when things crash into the planets or when planets hit planets/suns and it affects the orbits and other things making everything feel connected. Same with craters and stuff.” Then: “these are limited use and make it so they need a long time to recharge also the planet damage can naturally occur if they are losing orbit or get flung out or something etc. basically space physics.”

## What is missing today

A generated world (`src/components/expanse/`) is where the shared clock puts it (`expanse/gen/orbits.js`): every pilot sees it in the same place, and nothing can change that. The crews’ powers (`universe/shipPowers.js`: G and X) are for fights with the game’s own ships. A shot, a ram or a power does nothing to a planet: it is a solid the ship crashes into, and a place to land. There is no crater, no orbit that can change, no world that can fall into its star.

## The design

### The powers, on B (`universe/cataclysm/arms.js`, pure, tested)

One a crew, in flight on the universe map only (B is free in flight: on foot it is Rick’s gadget). A third tile beside G and X in the power bar (`PowerBar.jsx`, the kit’s `Powers`), written by `cataclysm/tile.js`.

| crew | power | what it does |
| --- | --- | --- |
| Luke and Artoo (X-wing) | Force lift | the world in front of the nose taken in the Force, carried ahead of the ship where you point, thrown along the nose (B again, or when the hold runs out) |
| Han and Chewie (Falcon) | Baradium payload | a payload flown in to the world and set off: a crater, and the world knocked off its orbit; a small one (under 24 in radius: the moons and the smallest rock worlds) breaks |
| Rick (cruiser) | Planet vaporiser | a beam held on the world; it heats, glows and cracks, and at full heat boils away into gas and molten shards. A big one takes longer; let go early, it cools |
| Walt and Jesse (RV) | Planet magnet | the world towed after the RV, held off its back (never pulled through it), let go where you leave it, on whatever path it is on |

They are rare: one or two uses (`PLANET_POWERS[id].uses`), each coming back on its own clock of seven to ten minutes of the wall’s time (`every`), kept in `localStorage` (`tp:planet-powers`) so reloading neither refills nor stops it. A press with no world in range (`range`, two to three thousand) spends nothing.

### The physics (`universe/cataclysm/cosmos.js`, pure, tested)

A world nobody touched stays on the shared clock. One that is hit, held, towed or heated gets a record; from the moment it is knocked loose it goes its own way:

- **Its star’s pull**, worked out from its own orbit (v² r, averaged over the system’s planets), so it follows the law wherever the law goes (the planet scaling session may change the law: this reads it).
- **A faster clock.** The law’s orbits take hours (16,384 s at an orbit of 1,000). A loose world runs WARP = 24 times faster, its velocity the law’s times 24 at the moment it goes loose: a gentle blow leaves it on much the same path, a hard one sends it in or out, and a world with its orbit’s speed taken off falls into its star in about two minutes.
- **What it can meet.** Its star takes it (a flare), inside ROCHE = 2.3 star radii the tides tear it apart first, and a gas giant’s tides tear a world a third its size inside 1.7 of its radii. Another world, on its orbit or loose: the smaller (under a fifth of the mass) breaks and the bigger is cratered and knocked by its share of the blow (over KNOCK = 0.6 u/s, it goes loose itself); two of a size both break when fast. Inside a bigger world’s pull (HILL = 7 of its radii) a loose thing falls round that world instead of the star: a moon knocked loose comes down on its planet.
- **Shards.** A world that breaks throws three to eight, small and hot, each a body that falls and craters what it hits (28 at most, gone after 150 s).
- **Heat.** The vaporiser heats a world; at full heat it boils away; let be, it cools in twenty-odd seconds.
- **Moons.** A moon rides its planet wherever the planet is moved; a world gone lets its moons go.

The scene steps it every frame on the frame’s time, with the shared clock’s for where the untouched worlds are. Events wait in a list until the player drains them (an event from a power’s own blow must not be lost to the next step). The worlds disturbed are saved (`tp:cosmos:<universe>`, the newest 48): a world gone stays gone, a loose one restored waits until its system is seen and then catches up (up to ten minutes, quietly).

### Where it meets the expanse (`expanse/scene/near.js`, `discs.js`, `expanse.js`)

One optional hook, `disturb.place(row, planet, system, at, t)` → 0 on its orbit, 1 moved (written into `at`), 2 gone. `near.js` asks it for each built planet and moon, after the law: a moved world’s body, solid and ring go where the physics has it; a gone one is hidden and has no solid, so the landing (which dives only into a body whose groups are visible) and the crash never find it. `discs.js` asks it for a far world’s disc. With no hook, nothing changes. `near.bodies()` (and `expanse.bodies()`) lends the built bodies, for aiming.

### What it looks like (`cataclysm/bursts.js`, `rays.js`, `craters.js`)

On the map’s classic WebGL renderer, GLSL. Sizes in the world’s radii, so a moon’s blow and a giant’s read alike.

- **Bursts** (pooled): the flash, a shock ring that runs round the world’s face, a fireball that cools from white through orange to smoke, rock thrown out (the house `lumpy`), a star’s flare when it takes a world, a shell of glowing gas when a world boils away.
- **Rays**: the vaporiser’s beam, the magnet’s arcs, the Force’s blue hold, a world’s heat (an orange glow that cracks), the payload in flight with its trail, and the hot shards.
- **Craters**: decals in the world’s own group (they turn with it), placed in its frame from the moment of the hit (`lib/space/spin.js`), lit from its star; a rock world’s floor glows molten and cools over half a minute; a gas giant’s is a dark bruise the clouds heal over four minutes.
- **Sound** (`cataclysm/sounds.js`, the synth’s voices) and **the crew’s word** (`cataclysm/lines.js`, through `Comms.jsx`), the camera’s shake by how near.

### What it touches in the scene

`universe/scene.js` makes the player (`cataclysm/play.js`), hands the expanse the hook, steps it each frame before the expanse, sends B to it in flight and the tile’s press, and cancels a power in progress (a held world let go on the path it has) on a jump, a crash, a dive, on foot or in the nav map.

## What is tested, and how it is checked

- `arms.test.js`: a use a press, the long clock, time away, the kept uses.
- `cosmos.test.js`: an untouched world on its orbit; a payload’s crater and knock; a loose world round its star on the faster clock; a world that loses its orbit torn by the tides and taken by the star; a held world inside the Roche line torn; a world thrown into another (the smaller breaks, the bigger is cratered and knocked); shards; heat that boils and cools; a moon carried with its planet; a moon knocked loose falling onto its planet; events kept till drained; a save and a reload with catch-up; the cap.
- `near.test.js`, `discs.test.js`, `expanse.test.js`: the hook moves, hides and restores a world, its ring and its solid.
- In a browser: `node scripts/cataclysm-check.mjs` (a dev server, a ship of each crew put by a generated world, each power used, the physics run on), its screenshots looked at.

## Not in scope

Another pilot online sees the shared clock: a world moved or broken is moved or broken for you alone. The hand-made worlds (the fandom planets, the Death Stars) are not touched. The G and X powers and the guns stay off the planets.
