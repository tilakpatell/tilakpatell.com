# Generated arrivals: one seeded flight in, smooth or crashed

## What was asked

The owner, 2026-12-13: “add the flying animation like hogwarts into the generated worlds maybe have the same kind with crash and non crash since generated you don't need it to be super custom like hogwarts”. [The decision](../../decisions/2026-12-13-a-generated-planet-is-arrived-at-by-one-seeded-flight.md) holds the choice and the six calls the coordinator set for the owner.

## Today (main at a31ce614)

- **The ways in.** E, the panel’s Go in and the nav map lead to the hand-made worlds only (`pages/Universe.jsx`’s `enter`, `enterDest`, both through `byId`). A generated planet is entered only by flying into its air.
- **A calm entry.** `universe/landing/sceneLanding.js`’s `generated()` → `down(…, 'land')`: the dive (`entry.js`’s `divePath`, `diveHeldFx`) through the deck the planet wears from orbit. At `DIVE.hand`, `hand()` asks `expanse/shared/flight.js`’s `route()`, and the page’s `landed()` covers and navigates to `/fly/<id>?at=lat,lon,bearing[,noon]` with `{ row, cover }`.
- **The flight page.** `pages/Fly.jsx` holds `.fly-cover` in that colour until the world is on. `expanse/flight/module.js`’s `prepare` waits for the first ground (`firstGround.js`) and draws once, warm. The ship starts at `arrivalShip`: 320 m up, nose −0.16, 110 m/s.
- **A hot entry** (over `ENTRY.fast`): `generated()` says it is too fast, and the ship goes on into the solid, the map’s crash, a crater. It never reaches the flight.

## The design

### The plan (`arrive/plan.js`, pure)

`arrivalOf({ outcome, landing, spec, groundAt, water, scale, view, reduced })` gives the arrival, or none: none means the flight starts as before.

The dice come from `seedOf(spec, start)`, a hash of the planet’s seed and the spot to 10 m. They choose:
- the side the ship turns onto its track from;
- the aim, 900 to 1,400 m ahead, within 15° of the track;
- the crash’s speed, ±10 %;
- the side its camera watches from.

**Smooth, about 6 s.** One quintic from the pose out of the cloud to `ARRIVE`’s exactly:
- It comes out pitched −0.75 at 230 m/s, and its place is as far back and up as the two speeds carry it over the time, about 900 m up and 830 m back, so the path neither overshoots nor sags.
- Nose, bank and speed come from how the path goes, its bank from the rate of turn.
- The ground is kept 60 m under it.
- It ends with no turn left: the flight’s step goes on from the same place, nose and speed.
- The camera is the flight’s own chase throughout, so there is no hand-over to make.
- Beats: `out` (0 to 1.2 s, the cloud clearing), `dive`, `level` (the last 1.5 s), `flight`.

**Crash, at rest in about 9 s, yours at once from there.** `lib/landing.js`’s `makeLanding`, given a world made of the flight’s:
- The ground is the flight’s `groundAt`.
- The scale is the hull’s length over the Falcon’s.
- It comes out of the cloud 190 m over the strike, going 72 m/s along and 34 m/s down.
- The strike is `strikeSpot`’s: the nearest dry point to the aim, no steeper than 0.3, whose plough line (350 m ahead) is dry too, looked for within 1,350 m.
- The camera chases, falls behind and watches the plough from a seeded side, then comes round onto the flight’s view of the parked ship (behind it and over it, by `view`).
- It is planned twice: the first run gives the rest’s heading, which that last view sits behind.
- Its end is the flight’s `'down'` phase, the ship level on its rest.
- Beats: `out`, `fall`, `strike`, `plough`, `rest`, `down`.

**Skim.** A crash with no dry strike in reach (a sea or lava world) is the smooth path flown down to 14 m over the surface, along it, and up onto `ARRIVE`: about 13 s.

**Calmed.** With motion calmed there is no smooth arrival. A crash is planned and starts at its rest at once.

### The look (`arrive/look.js`, pure)

- **The cloud:** the deck dived through (the page’s state), else the sky’s clouds, else its high sky.
- **The dust:** the ground’s paint at the strike (`biomeTint.js`’s `paintAt`), a quarter of the way to white.
- **The smoke:** a burnt dark with a little of the low sky in it.
- **The spray:** the water’s colour, paler.
- **The weather and the sky:** the flight’s own, already round the camera.

### Readied under the cover (`arrive/prepare.js`)

`readyArrival(steps)` runs the steps the module waits on, each with its time (`STEP_MS`):
- the ground in round the strike and its plough, on real leaves, not covers: 4 s;
- the plan: 1.5 s;
- the hull’s `ready`: 3 s.

A step that runs out, fails or gives nothing gives the arrival up. The flight starts at `ARRIVE`, and the console says why, once a visit.

### The flight (part 2: the planet-flying lane’s files)

- `Fly.jsx` hands on the state’s `landing`.
- `module.js` starts in a phase `'arrive'`: no keys are bound, and there is no crash rule or respawn. The ship is posed from the plan each frame on the wall clock, the camera from the plan where it gives one.
- The touch controls are hidden until the hand-over, then shown at 44 px or more.
- `landing.js` gains `parkAt(ship)`, to start in `'down'`.
- The puffs and the furrow are `lib/three/landing.js`’s `drawLandingWith(CLASSIC, { ship: false })`, which draws no ship of its own. Their count follows the tiers already there: `PUFFS` low 90, mid 140, high 200, ultra 240.

### The crash from the map (part 3)

`sceneLanding.js`’s `generated()` sends a hot entry into a landable body down as a dive, with `why: 'hot'` and its `roughFx`. `route()` carries `landing: 'crash'` in its state.

## How it is tested and checked

- **`arrive/*.test.js`:**
  - the dice;
  - the smooth path’s start, end, smoothness and clearance;
  - the crash striking within 30 m of its aim, never under the ground before it, at rest by 9.5 s, flat and dry, the camera ending behind the wreck;
  - the island found from an aim in the sea;
  - the skim;
  - calmed motion;
  - the give-up path.
- **`scripts/fly-arrival-check.mjs` (part 4):** both kinds from the map, on desktop and on both tablets by touch, with:
  - the strike’s ground a real leaf;
  - holes in the ground through the descent at 1024 × 768 in SwiftShader and at desktop size;
  - frame times p50 and p95 during the arrival against level flight, per tier;
  - the touch controls at the hand-over;
  - pictures of each beat in `docs/superpowers/evidence/generated-arrivals/`.

## Not in scope

- A planet made by hand.
- A film.
- Another way in than flying into the air.
- Giants and pocket universes, which keep the map’s plunge.
