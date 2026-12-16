# Architecture: the engines

Every ship’s engines: what each kind of engine does, the glow in its nozzles, its light on the hull, its plume where it has one, and how all of it is measured. One of the map’s parts: [the index](../architecture.md) names them all, and [`DOCUMENTING.md`](../DOCUMENTING.md#an-architecture-entry) says how an entry is written. The files that draw the engines today are still entries of [the ship in flight](universe-flight.md) (`src/components/universe/engines.js`, `shipExhaust.js`, `src/lib/flight/exhaustSpec.js`, `nozzle.js`); they move here as each is moved onto the one system ([what is left](../superpowers/left/universe-flight/every-engine-onto-one-system.md)).

## Where things live

### The engines

- `scripts/engine-shots.mjs`, `scripts/engine-samples.mjs` (pure, tested), `scripts/engine-table.mjs` and `scripts/preview/engines.html` — the engines measured. The stage (`engines.html`, through the dev server) draws any one ship as the universe map does: the ship you fly built and mounted as the map mounts it, with its nozzles handed to the light pool as `spaceLight.js` hands them; a fleet ship made by the map’s fleet (`glbFleet.js`) with the map’s engines on it; the map’s post (`post.js`: the chain bloom, the film, its one exposure) over one sun at the key’s full strength, and a little even light where the map has its sky’s. `engine-shots.mjs` runs it for every ship at Ultra and Low: a titled sheet a ship (five views by idle, cruise and boost) and the numbers a look cannot give, read off the pixels by `engine-samples.mjs`: each bell’s luminance at its centre, middle and rim (`profile`), white past its lip, the bloom’s reach in the bell’s own widths (`bloomReach`: the same frame with its bloom and without), the hull’s light beside the bell against the same hull 50 m further off, the hull’s clipped share in the sun (`clippedShare`), the lights, and the frame’s draw calls and triangles. `verdict` says in words what reads as wrong of a bell. `engine-table.mjs` joins those numbers to the inventory read off the code. Software GL only: a frame’s milliseconds there say nothing of a real chip. [The numbers and the sheets](../superpowers/evidence/engines/README.md). Dev hook: `window.__engines` (the stage’s).
- `src/lib/flight/engineKinds.js` (pure, tested) — what each kind of engine does, before how it looks: `ENGINE_KINDS`, the table below; `KIND_OF` takes a drive of `exhaustSpec.js` to its kind and `kindOf(ship)` a ship (null for a traveller with no engine); `LEVELS` the thrust at idle, cruise and boost (`nozzle.js`’s `thrust`); `brightness` (the thrust squared), `plumeAt` (a plume in the air round it, its edge by the pressure’s square root, diamonds only over half thrust and only in air), `temperatureAt` and `blackbody` (Planck’s law against the CIE 1931 matching functions, to linear sRGB) for a kind whose colour is its gas’s, `cooled` (the glow after shutdown). Nothing draws from it yet: the shared system that will is [what is left](../superpowers/left/universe-flight/every-engine-onto-one-system.md).

## The engine kinds

The owner, 2026-12-15: “The exhaust and flames of the ships, made ultra photorealistic, like GTA 6 and Cyberpunk, not cartoony”; “the star destroyer exhaust is just wrong, it’s not like a massive flame”; “it should have proper lighting in the exhaust directly mapped to the model area, not just a round light”; “a star destroyer does not have a tail”. The mechanics come before the look, so they are one table, `ENGINE_KINDS`, and a ship has the kind its own model shows.

| kind | whose | plume | in vacuum | in air | colour |
| --- | --- | --- | --- | --- | --- |
| `ion` | ion and sublight drives: every capital ship and most fighters | none, and no trail | a glow deep in the nozzle, hottest at the throat, falling to the rim, a darker lip; at most a faint ionised haze 0.6 of a nozzle radius past the mouth | the same glow; the haze to 2.5 radii, and heat shimmer behind the nozzles (0.5) | the ship’s own drive’s (`exhaustSpec.js`’s `SHIPS`) |
| `rocket` | chemical and thermal rockets and afterburners, only where a craft’s own model has them (the RV) | a volume | 5 radii long, 2.6 wide, nearly transparent (0.14), no diamonds | 16 radii, tight (0.85), opaque (0.9), shock diamonds over half thrust; full shimmer; lit smoke | its gas’s temperature, a blackbody’s: 1,500 K idle, 2,400 K cruise, 3,300 K boost |
| `jet` | atmospheric jets and repulsors | none | a dull glow in the duct | heat shimmer (0.9), a haze of 1.2 radii, dust off the ground from 10 radii up, down-wash on water and sand | a blackbody’s: 900 K, 1,300 K, 1,900 K |
| `plasma` | Rick’s portal-fluid drives: the cruiser’s cans, the saucers’ | a volume, in the show’s style on real light | 4 radii, 1.3 wide, half opaque | 8 radii, standing shocks (0.6) | its fuel’s, the ship’s own |

Every kind keeps these:

- **Brightness and size follow thrust.** Idle is 0.2, cruise 0.6, boost 1 (`LEVELS`); the glow’s radiance is the thrust squared (`brightness`: idle a twenty-fifth of the boost’s, cruise a little over a third), and the ramp is the drive’s spool (`exhaustSpec.js`), never a step.
- **The glow is HDR and has depth.** `glow` gives the throat, the rim and the lip as radiance over the film’s white: an ion drive’s 6, 0.5 and 0.04, with the throat 1.4 radii down the bell. Only the throat blooms, and the bloom stays under one bell’s width.
- **Each nozzle is a light.** `light` is its reach in nozzle radii and its cone about the nozzle’s axis: one shaped light a nozzle, inside its bounds.
- **Flicker is tiny and fast** (`flicker`: 2 to 7% at 19 to 31 Hz), the glow cools after shutdown (`cool`: 1.5 to 6 s to a twentieth), and the metal near the throat takes a heat tint (`heatTint`, in radii).
- **Shimmer and the ground are the air’s.** No kind shimmers in vacuum; each stirs the ground from its own height (`ground`).

Which ship has which kind, how many nozzles, and what draws it today: [the table of every ship](../superpowers/evidence/engines/2026-12-15-every-ship.md).
