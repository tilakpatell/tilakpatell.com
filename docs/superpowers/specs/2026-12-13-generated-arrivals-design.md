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

**Set down, about 6.6 s to the ground, parked: a calm dive's way in since 2026-12-14** (`ARRIVE_IN.smooth.ends` `'land'`; `'fly'` gives the flown-on smooth arrival below, as it was, and is reversible by that one constant). Hogwarts’ non-crash sets down, and the owner asked for the same two kinds as Hogwarts’, so a calm dive sets down too:
- **The site** (`landSpot`): the nearest dry point, within 1,350 m of an aim 700 to 1,100 m ahead, whose ground 25 m round it at eight points is within 0.08 of its middle’s. Rings 40 m apart: at most 9 reads a point, 3,577 points (32,193 reads at most). Measured in Node on real planets: 13 to 697 reads and at most 4.6 ms where a site was found; 3,578 to 7,481 reads and 8 to 28 ms for the whole calm arrival where none was.
- **The way down** is Hogwarts’ own (`hogwarts/rules/landing.js`’s smooth keys) turned onto the site and the dive’s way, through `lib/landing.js`’s smooth plan, unchanged: down out of the cloud, slowed to a hover, turned 0.9 to 1.6 rad (seeded either way), gear down, set down at 6.6 s in its own downwash. Its approach must keep 6 m over the ground till 4.25 s; it is tried along the dive’s way, then 0.5 and 1 rad off it either way.
- **Its end** is the flight’s `'down'` phase, parked, as a crash’s: Get out, Rise and Take off. The site is cleared of clutter for the visit (`clearingOf`), as a crash’s plough is.
- **No site**, or no clear approach: the smooth arrival flown on, below. Motion calmed: parked there at once.

**Smooth, flown on, about 6 s** (`ends` `'fly'`, or nowhere to set down). One quintic from the pose out of the cloud to `ARRIVE`’s exactly:
- It comes out pitched −0.75 at 230 m/s, and its place is as far back and up as the two speeds carry it over the time, about 900 m up and 830 m back, so the path neither overshoots nor sags.
- Nose, bank and speed come from how the path goes, its bank from the rate of turn.
- The ground is kept 60 m under it.
- It ends with no turn left: the flight’s step goes on from the same place, nose and speed.
- The camera is the flight’s own chase throughout, so there is no hand-over to make.
- Beats: `out` (0 to 1.2 s, the cloud clearing), `dive`, `level` (the last 1.5 s), `flight`.

**Crash, at rest in about 9 s, yours at once from there.** `lib/landing.js`’s `makeLanding`, given a world made of the flight’s:
- The ground is the flight’s `groundAt`.
- The scale is the hull’s length over the Falcon’s.
- It comes out of the cloud 170 m over the strike, going 72 m/s along and 34 m/s down.
- The strike is `strikeSpot`’s: the nearest dry point to the aim, no steeper than 0.3, whose plough line (350 m ahead) is dry too, looked for within 1,350 m.
- The camera chases, falls behind and watches the plough from a seeded side, then comes round onto the flight’s view of the parked ship (behind it and over it, by `view`).
- It is planned twice: the first run gives the rest’s heading, which that last view sits behind.
- Its end is the flight’s `'down'` phase, the ship level on its rest.
- Its plough and its rest are cleared of clutter for the visit (`clearingOf`, 2026-12-14): on Biadi the wreck came to rest inside a pine’s crown, where no camera place could see it.
- Beats: `out`, `fall`, `strike`, `plough`, `rest`, `down`.

**Skim.** A crash with no dry strike in reach (a sea or lava world) is the smooth path flown down to 5 m over the surface, along it, and up onto `ARRIVE`: about 13 s whole. Its `still` is the bottom of the skim, about 5 s in, level and low. Any input from there hands the stick over, flying on from where it is. Only with no input does it fly the pull-up itself.

The skim's height was 14 m until 2026-12-14. From a chase 19 m behind and 5 m above, the water under a ship 14 m up is below the bottom of the view, so a skim did not read as one, and its spray could not be seen. At 5 m the hull is about 3 m over the water. The pull-up from there is no steeper than from 14 m: the nose at most 0.52 rad (0.51 from 14 m), the climb at most 74.6 m/s (72.4). Nothing under the low path may stand within 4 m of it (`ARRIVE_IN.skim.clear`): where an islet, a stack or a reef would, the skim flies at 14 m (`high`), and where even that would meet it, the smooth path, never a skim through rock.

**The stick.** No kind keeps it past `HANDS_BY` (9.6 s): a smooth arrival’s whole, a crash’s rest, a skim’s bottom. A test holds all three.

**Calmed.** With motion calmed there is no smooth arrival. A crash is planned and starts at its rest at once.

### The look (`arrive/look.js`, pure)

- **The cloud:** the deck dived through (the page’s state), else the sky’s clouds, else its high sky.
- **The dust:** the ground’s paint at the strike (`biomeTint.js`’s `paintAt`), a quarter of the way to white.
- **The smoke:** a burnt dark with a little of the low sky in it.
- **The spray:** the water’s colour, paler, thrown off a skim’s bow and its sides as puffs (`arrive/spray.js`): carried on with the hull’s speed, which the air takes off it over 0.6 s, so the chase sees it round the ship; its most at 8 m over the water or lower, none above 16 m; at most 60 at once, never more than the tier’s puffs. Drawn in the landing’s own puffs (`lib/three/landing.js`’s `puffsWith`), as their dust kind in the spray’s colour, so no shader of its own.
- **The weather and the sky:** the flight’s own, already round the camera.

**A smooth arrival has no cloud of its own** (decided 2026-12-14, and reversible). The cloud it comes out of is the page’s cover, in the deck’s colour, which fades over its first second (0.8 s, `.fly-cover` in `flight.css`). A calm dive into Biamiale on the map, at 1024 × 768 by touch, shows the cover at 41 % at 0.84 s, the ship 700 m up and falling ([the picture](../evidence/generated-arrivals/smooth-dissolve-1024x768-touch.webp)). Puffs of cloud under the cover would be a second cloud behind the first, fading out as it did. A crash keeps its own cloud: it comes out 170 m over the ground, close enough for the cloud to stand round the camera after the cover has gone.

### Readied under the cover (`arrive/prepare.js`)

`readyArrival(steps)` runs the steps the module waits on, in order, all of them within one time, `WITHIN` (4 s), not a time each:
- the ground in round the strike and along its plough, on real leaves, not covers (the ground’s `depthUnder(x, z)` at the depth needed, or P1’s `stats().under`, whichever is on `main` then);
- the plan;
- the hull adopted and its shaders made, before the warm draw.

The world being let go is checked between steps, as `prepare`’s `on()` is today. Progress is reported inside the loader’s share for it, below 0.7, so the loader never goes back. A step still running when the time is up, a step that fails or gives nothing, or the world let go gives the arrival up. The flight starts at `ARRIVE`, and the console says why, once a visit.

### The flight (part 2: the planet-flying lane’s files)

- `Fly.jsx` hands on the history state’s `arrival` (`'smooth'` or `'crash'`; anything else, or no state, is none) as an `arrival` prop. `props.landing` stays the object it is (`chart`, `start`), and so does everything that reads it. With no state the flight starts as it does today, byte for byte: `online-check --fly`, the flight’s sky and shore shots and the Worlds jobs enter so.
- `'arrive'` is one of `landing.js`’s phases, not a second variable in the module. The module enters it, and leaves it for `'fly'`, or for `'down'` with `parkAt` for a wreck. The keys (`sync()`), the respawn, the crash rule and the HUD’s offer all read `landing.phase`, so none acts in it: G, R and T can’t fire, and the HUD offers nothing. The ship is posed from the plan each frame on the wall clock, and the camera from the plan where it gives one. `shared.step` runs on, so the room sees the arrival. The module’s own `down` (crashed, waiting to respawn) is not the wreck’s `'down'`.
- Taking off from a wreck works as from any landing: R, from `'down'`.
- The touch controls are hidden until the hand-over, then shown at 44 px or more.
- `landing.js` gains `parkAt(ship)`, to start in `'down'`.
- The puffs and the furrow are `lib/three/landing.js`’s `drawLandingWith(CLASSIC, { ship: false })`, which draws no ship of its own. Their count follows the tiers already there: `PUFFS` low 90, mid 140, high 200, ultra 240.

### The crash from the map (part 3)

`sceneLanding.js`’s `generated()` sends a hot entry into a landable body down as a dive, with `why: 'hot'` and its `roughFx`. `route()` carries `arrival: 'crash'` in its state (`'smooth'` for a calm dive).

## How it is tested and checked

- **`arrive/*.test.js`:**
  - the dice;
  - the smooth path’s start, end, smoothness and clearance;
  - the crash striking within 30 m of its aim, never under the ground before it, at rest by `HANDS_BY` (9.6 s), flat and dry, the camera ending behind the wreck;
  - the island found from an aim in the sea;
  - the skim;
  - calmed motion;
  - the give-up path.
- **`scripts/fly-arrival-check.mjs` (part 4):** both kinds, from the map and from a route that sets the state, never by changing the checks that enter with none, on desktop and on both tablets by touch, with:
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
