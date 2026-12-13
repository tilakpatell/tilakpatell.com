# Hand-off: the planet flight’s light

A lane of the planet flight (`/fly`, `src/components/expanse/flight/`), cut from the high-definition audit: how a planet’s ground, its ship and what stands on it are lit. Since 2026-12-13 the land shades itself from the sun and the sky (a horizon baked per leaf in the terrain worker, `horizon.js`), one shadow map follows the ship (`flightLight.js`), the planet’s own dome is the environment in the sky light’s place, and a meter holds bright ground (snow, salt) under the tone map’s shoulder (`lightRules.js`). The meter is on every tier; the rest is High’s and Ultra’s, never by touch. The flight’s other lanes (its ground, water, sky, landing, life) are the galaxy’s hand-off.

## The designs

- `../research/2026-12-13-high-definition-audit.md`: the audit that cut this lane, and its picture of Hoth.
- `../decisions/2026-12-13-the-planet-flight-is-lit-by-its-own-sky.md`: why the land’s shade is baked and not mapped, why the environment replaces the sky light, the meter, and why there is still no bloom.
- `evidence/flight-light/README.md`: Hoth and Mustafar before and after from the same poses, with their numbers.
- `../architecture/runtime.md`, the planet flight’s entry: where each piece lives.

## Landed

What has landed here is recorded in [`landed/flight-light.md`](landed/flight-light.md), an entry a change, the newest at its end: search it for a file or a name rather than read it whole. A session that lands work here moves its line from “Left” to the end of that record, in the same pull request.

## Left

- **Frame times on a real chip** (owed: `scripts/perf-probe.mjs` at `high` and `ultra`, and on a supported tablet, where the shadows are off). Everything was seen in software GL only. Set the ladder’s `slow` and `room` (20 and 15 ms, `flightLight.js`) and `SHADOW_SPAN` by them.
- **The worker’s cost.** The horizon adds about 10 ms a leaf to the terrain worker (9 ms for the leaf itself), so High’s ground streams in more slowly at the start. If that is felt, read it every fourth vertex of the 33-grid too, or bake the sky’s share from the leaf’s own grid.
- **The clutter in the shadow pass.** An instanced pool draws every instance into the map, near the ship or not. If the pass is dear on a chip, give the pools a near copy for the shadow (the slots within the map’s square), or leave the trees out.
- **The meter’s key** (0.62, `METER`) was set by eye in software GL; look at it on the owner’s screen over Hoth, Pluto and a generated ice or salt world.
- **A sun that moves.** If a flight’s hour ever turns, the horizon is owed again as it moves (a leaf baked for one sun is wrong for another).
- **The environment’s cap** (`GAIN.max`, 2): Mustafar’s dome is near black, so its sky light keeps most of the ambient and the dome adds a red tint. If a dark world reads too grey, raise the cap a little, not to the 8 that flooded Mustafar red.
- **Bloom**, only if a planet gets something truly brighter than white: then the flight goes on the runtime’s chain (`look.js` says why it is off).

## Checks

- `npx vitest run src/components/expanse/flight/` (the rules: `horizon.test.js`, `lightRules.test.js`; the leaves asked with the sun, `groundCore.test.js`; an answer with its shade whole, `ground.test.js`).
- `cd proofs && lake build Proofs.FlightLight`: the meter never raises the exposure, holds lit ground at the key, keeps a dark world’s, and never brightens for brighter ground; the sky seen lies in [0, 1].
- In a browser at `tp-quality` high, `/fly/hoth` and `/fly/mustafar`: `window.__FLIGHT__.light()` says whether the shadows are drawn, the sky baked, its gain, the casters and the exposure.

## The owner’s rules

- 2026-12-13, through the audit: the site should stop reading as a web game of the 2010s and look really good and high-definition on the web.
- `docs/health/RULES.md`: anything that costs a frame is High’s and Ultra’s and shed before sharpness; phones use Classic.
