# Engine plumes, solved ahead of time

## What was asked

The owner, about the ships lane: “ships and different site animations have proper vfx and Houdini”; “Make sure you stress everything must be photorealistic and AAA style and work on makign everything AAA.” Earlier, about the engines (2026-12-15, [the engines’ page](../../architecture/engines.md#the-engine-kinds)): “The exhaust and flames of the ships, made ultra photorealistic, like GTA 6 and Cyberpunk, not cartoony”; “a star destroyer does not have a tail”.

The lane’s brief for this step: a plume solved in Houdini for each kind of engine in `src/lib/flight/engineKinds.js`.

- **In vacuum:** the throat white-hot, and a jet that is bright at the lip, spreads fast and is gone within a few bell widths. Never smoke.
- **In air:** a tight jet with shock diamonds, shimmer behind it, and dust thrown up near the ground.
- **Always:** throttle and boost are an axis of the data, the loop has no seam, and nothing is a cone with a gradient.
- **First:** the X-wing, all the way into the game.

## What is wrong today

The before set was taken 2026-12-17 on the RTX 5090 at 3840×2160 (`scripts/engine-shots.mjs`; the 100% crops by `scripts/ships/plume-crops.mjs`).

- **The RV** is the one ship with a plume: a round, soft orange ball over its nozzle at every throttle (`engines.js`’s raymarched flame, a noise cone).
- **The ion kind** (the X-wing, the Falcon and every capital ship) has no gas past the lip at all. Its mouths are flat discs.
- **Rick’s cruiser** burns white smoke-like puffs.
- Nothing about any of these was solved; each is noise shaped by hand.

## The design

### Made ahead: `scripts/houdini/ships/plume_bake.py`

One Pyro solve per kind, per medium (vacuum or air) and per thrust (idle 0.2, cruise 0.6, boost 1: `engineKinds.js`’s `LEVELS`), in nozzle radii.

- **The feed.** Hot gas is fed across a mouth one radius wide every frame, at the kind’s exit speed and temperature. The rim is already turning outward: the lip’s expansion fan, wide into vacuum and narrow into air.
- **Expansion.** Pyro’s Add Expansion swells the hot gas (`flame`) as it leaves: hard into vacuum, hardly at all into air at its own pressure.
- **Turbulence.** Disturbance and turbulence break the shear layer. There is no buoyancy.
- **The feed’s form.** The feed goes in as VDBs, its velocity one vector VDB: the solver reads no vector source given as three volumes. It also feeds `density` as the gas’s marker, because the sparse solver keeps only the tiles that density marks.

It writes two pictures, read in the plume’s own coordinates (s along the axis from the mouth, r out from it):

- **The mean** (s × r, the three thrusts stacked). The solve averaged round the axis and over its settled frames: emission (`flame` × temperature², so the hot core dominates and the cooled plume fades), temperature as a share of the exit’s, the smoke an air plume carries, and the plume’s half-width at each s.
- **The detail** (θ × r in half-widths × s). The boost’s turbulence as a ratio to the mean, made periodic down s (the window’s end faded into its start), so it scrolls down the plume at the gas’s speed with no seam, for ever.

Shock diamonds are not in an incompressible solve. Where a kind has them (rocket and plasma, in air, over half thrust), they come from the jet’s Mach number: Prandtl’s cell length, 1.31 D √(M² − 1), each cell weaker than the last. They are multiplied into the solved emission, and the bake’s JSON says so.

`scripts/ships/plume-pack.mjs` makes lossless WebPs. They go to the bucket under a prefix of their own (`plumes/`), with the JSON committed beside them.

### Live: the raymarch

`src/lib/three/plumeVolume.js` and its node twin `plumeVolumeNodes.js` are the shader. `src/lib/flight/plumeField.js` is the pure part, tested: the field’s layout, which two thrusts a thrust falls between, and where the detail is at a time.

- **What is drawn.** Each nozzle gets one instance of a box round its plume, a draw for every plume on the map.
- **The march.** The march samples the mean at the thrust (blending the two baked thrusts it falls between), modulates it by two scrolls of the detail at different speeds and turns, and colours it.
  - An ion or plasma drive is its drive’s own colour, made white where the gas is hottest.
  - A rocket or a jet is a blackbody at its temperature (`engineKinds.js`’s `blackbody`, as a small table).
  - An air plume’s smoke takes light from the key.
- **The film.** It is additive and HDR. Only the core near the lip passes the bloom’s threshold.
- **Every level is the same picture.** A level sets only the march’s steps, jittered, and the shared post’s resolution.

`src/components/universe/engines.js` draws it for any handle whose kind has a bake, in place of the old flame.

### Order

1. The ion kind, in vacuum and air, on the X-wing, judged by the manager before anything else.
2. The rocket (the RV) and plasma (Rick’s cruiser’s cans, where the sculpt’s own jets give way), then the jet.
3. Heat as refraction from a solved flow (a separate design and pull request).

## How it is checked

- **Tests.** `plumeField.test.js` tests the layout, the thrust blend, and the scroll’s continuity across its wrap. The shader’s text is tested to build on both renderers.
- **Pictures.** The before set’s shots are taken again at 4K Ultra and on Low, with 100% crops, still and in motion. They are set beside the 1977 and 1980 films, Rogue One, and photographs of ion thrusters and of rocket plumes in vacuum. The manager judges them.
- **Cost.** The frame’s cost is measured on the 5090, and estimated for a laptop.

## Not in scope

The bank’s glow inside the bell and its light on the hull (`engineBank.js`, `nozzleGlow.js`) stay out of this design: the Star Destroyer’s builder holds those files. Heat shimmer, engines that start, stutter and die, and entry burns are later steps of the lane.
