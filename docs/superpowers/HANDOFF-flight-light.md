# Hand-off: the planet flight’s light

A lane of the planet flight (`/fly`, `src/components/expanse/flight/`), cut from the high-definition audit: how a planet’s ground, its ship and what stands on it are lit. Since 2026-12-13 the land shades itself from the sun and the sky (a horizon baked per leaf in the terrain worker, `horizon.js`), one shadow map follows the ship (`flightLight.js`), the planet’s own dome is the environment in the sky light’s place, and a meter holds bright ground (snow, salt) under the tone map’s shoulder (`lightRules.js`). The meter is on every tier; the rest is High’s and Ultra’s, never by touch. Since 2026-12-14 the lane is the photoreal push’s for a planet’s surface (the owner: “photorealistic”, not “like 2010 game”): the far ground is fogged by the depth of the planet’s own air (`aerial.js`), and the list below is what stands between the flight and that ask. The flight’s other lanes (its ground, water, sky, landing, life) are the galaxy’s hand-off.

## The designs

- `../research/2026-12-13-high-definition-audit.md`: the audit that cut this lane, and its picture of Hoth.
- `../decisions/2026-12-13-the-planet-flight-is-lit-by-its-own-sky.md`: why the land’s shade is baked and not mapped, why the environment replaces the sky light, the meter, and why there is still no bloom.
- `evidence/flight-light/README.md`: Hoth and Mustafar before and after from the same poses, with their numbers.
- `../architecture/runtime.md`, the planet flight’s entry: where each piece lives.
- `../research/2026-12-14-a-planets-surface-against-the-photoreal-list.md`: the flight against the owner’s list, view by view, and Astra’s shaders against the port.
- `../decisions/2026-12-14-the-flights-fog-is-its-airs-depth.md`: why the fog is a closed-form depth and not Astra’s march, and what that leaves.
- `evidence/flight-air/README.md`: the air’s fog before and after from the same cameras, with their counts.
- `../decisions/2026-12-14-a-generated-planets-flats-wear-their-soil.md` and `../assets/flight-soils.md`: the soil a flat wears by the planet’s kind, the bands that carry its grain to the haze, the scans’ credits and bytes.
- `../decisions/2026-12-14-a-generated-planets-day-turns.md`: the day’s length, why the land keeps its horizon and not its shade, the exposure’s rule; `evidence/flight-day/README.md` has one spot at noon, dusk and night.

## Landed

What has landed here is recorded in [`landed/flight-light.md`](landed/flight-light.md), an entry a change, the newest at its end: search it for a file or a name rather than read it whole. A session that lands work here moves its line from “Left” to the end of that record, in the same pull request.

## Left

- **The photoreal push, in order** (2026-12-14; one pull request each, the rule first and tested). (1) *The day, what it leaves*: it turns since 2026-12-14 ([the decision](../decisions/2026-12-14-a-generated-planets-day-turns.md)); owed are a settlement’s lamps at night (with the lit models and a bloom), a morning’s low haze (more aerosol at a low sun, `aerial.js`), a clock the map and other pilots share, the fifty authored planets’ own day, and the dome’s moons and rings turning with it (they stay where the sky was made). (2) *Light*: cascades on High and Ultra so shadows reach the distance, the sky’s light occluded under rocks and the ship, the ground’s own bounce. (3) *Worn ground, what it leaves*: a generated planet’s flats wear a soil’s scan and its grain is carried to the haze since 2026-12-14 ([the decision](../decisions/2026-12-14-a-generated-planets-flats-wear-their-soil.md); the scans were never too coarse, as this line once said: Astra’s are 4,096 px over 8 m). Owed: relief near the eye (parallax, or the mesh displaced), decals (cracks, stains, tracks), more than one soil a kind (a desert’s gravel pans, an ocean world’s beach), wetness that darkens the soil’s scan, scatter with contact shade that comes in unseen (rocks tilted to the slope, lichen and snow on them, as Astra’s are), the authored planets’ ground (`lib/three/groundLook.js`: 1,024 px scans, faded out by 160 m), and Mid’s, Low’s and touch’s lighter share of all of it. (4) *Weather*: cloud decks that shade the air and the ground by a column, wet ground that darkens and reflects, puddles in low ground; the flight has no chain, so a reflection is the environment’s or a planar one until it does. (5) *Water*: a spectrum in place of three sines, whitecaps, the sky and sun’s path reflected.
- **The air’s fog, what it leaves** ([the decision](../decisions/2026-12-14-the-flights-fog-is-its-airs-depth.md)). The sky’s colour stands in for the in-scattering integral, and the mix is on the screen’s numbers after the tone map: both go when the flight draws through a chain. The air under a cloud is not shaded. An authored world takes a grey haze by its old `fog.far`; giving the fifty their own air’s numbers is owed. Seen in software GL only: the cost of the fog’s sums on a chip is owed (`scripts/perf-probe.mjs`).
- **What is still flat colour** (`look.js` names them): the stand-in wedge and the shared world’s pieces, an event’s, an occurrence’s and the life’s code-built pieces, a wonder’s floating rock. Each is owed a standard material on scanned maps.
- **Frame times on a real chip** (owed: `scripts/perf-probe.mjs` at `high` and `ultra`, and on a supported tablet, where the shadows are off). Everything was seen in software GL only. Set the ladder’s `slow` and `room` (20 and 15 ms, `flightLight.js`) and `SHADOW_SPAN` by them.
- **The worker’s cost.** The horizon adds about 10 ms a leaf to the terrain worker (9 ms for the leaf itself), so High’s ground streams in more slowly at the start. If that is felt, read it every fourth vertex of the 33-grid too, or bake the sky’s share from the leaf’s own grid.
- **The clutter in the shadow pass.** An instanced pool draws every instance into the map, near the ship or not. If the pass is dear on a chip, give the pools a near copy for the shadow (the slots within the map’s square), or leave the trees out.
- **The meter’s key** (0.62, `METER`) was set by eye in software GL; look at it on the owner’s screen over Hoth, Pluto and a generated ice or salt world.
- **The environment’s cap** (`GAIN.max`, 2): Mustafar’s dome is near black, so its sky light keeps most of the ambient and the dome adds a red tint. If a dark world reads too grey, raise the cap a little, not to the 8 that flooded Mustafar red.
- **Bloom**, only if a planet gets something truly brighter than white: then the flight goes on the runtime’s chain (`look.js` says why it is off).

## Checks

- `npx vitest run src/components/expanse/flight/` (the rules: `horizon.test.js`, `lightRules.test.js`, `aerial.test.js`, `skyLook.test.js`; the leaves asked with the sun, `groundCore.test.js`; an answer with its shade whole, `ground.test.js`).
- `cd proofs && lake build Proofs.FlightLight`: the meter never raises the exposure, holds lit ground at the key, keeps a dark world’s, and never brightens for brighter ground; the sky seen lies in [0, 1]. `lake build Proofs.Aerial`: the air’s path, what comes through and the fogged colour. `lake build Proofs.FlightDay`: the turn, the exposure’s opening, the shared horizon.
- `OUT=lab/survey node scripts/flight-survey-shot.mjs <planet> --hours noon,dusk`, through `npx vite --port 5188`: a planet from altitude, low and landed, with each frame’s draw calls and triangles; the same cameras before and after a change. `<planet>@t:noon`, `@t:dusk`, `@t:midnight` turn one spot’s day to that hour (`window.__FLIGHT__.day`: `period`, `t`, `at(t)`, `hold(on)`, `sun()`).
- In a browser at `tp-quality` high, `/fly/hoth` and `/fly/mustafar`: `window.__FLIGHT__.light()` says whether the shadows are drawn, the sky baked, its gain, the casters and the exposure.

## The owner’s rules

- 2026-12-13, through the audit: the site should stop reading as a web game of the 2010s and look really good and high-definition on the web.
- 2026-12-14: “I want you to fully overhaul universe system and make it like astra universe in the sense that it’s realisitc”; “we want it photorealistic”; “It shouldnt look … like 2010 game”; the ground to read as the modern Grand Theft Auto games do. `docs/health/RULES.md`, “Photoreal”.
- `docs/health/RULES.md`: anything that costs a frame is High’s and Ultra’s and shed before sharpness; phones use Classic.
