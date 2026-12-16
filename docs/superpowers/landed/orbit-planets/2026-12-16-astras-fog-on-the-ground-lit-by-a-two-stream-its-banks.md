# Astra's fog on the ground, lit by a two-stream, its banks by measured cover

**Astra's fog on the ground, lit by a two-stream, its banks by measured cover** (2026-12-16, `claude/astra-ground-fog`). The air lane's fog under the `clouds` switch. It is a layer in the air's own march, so the ground, the far land and the sky are veiled by one medium, lit by the sun through the cloud above and by its own scattered light.

- `src/astra/fog.js` (tested in `src/astra/tests/fog.mjs`) sets when a place has fog, from humidity, wind, cold and the sun's height. Fog is 0.5 to 20 per km (visibility 7.8 km to 196 m, Koschmieder) and 40 to 200 m deep. A host may give the frame `fog: { perKm, depth, cover, base }`.
  - `fogMean` gives a step's exact share of a layer that thins as e^(−z).
  - `fogEdge` gives the banks' edge as a measured quantile of the noise.
  - `fogDiffuse` gives the light scattered more than once.
- **The light, derived, not guessed.** The deep fog was too dark under a guessed term. Now:
  - Light scattered once is the sun at the fog's top, through the cloud along the sun (the gaps are shafts). It is delta-scaled with the droplets' phase (g 0.85, from Mie theory and OPAC's fog type). The forward peak, g² of the light, is the glow round a sun seen through fog.
  - Light scattered more than once comes from a two-stream (Eddington, delta-scaled, Meador and Weaver 1980) for a layer that absorbs nothing over ground of known albedo, grass 0.17 to snow 0.8 by the climate's snow share. It is solved in closed form for a sun and a sky of flux 1.
  - The tests hold its fluxes:
    - over a white ground everything comes back (1 + μ, to 1e-9);
    - with no fog the light is the ground's and the sky's;
    - a thick layer over black ground lets through 1/(1 + γT′), the classic thick-cloud transmission;
    - fluxes are never negative, and a whiter ground is brighter everywhere in the fog.
- **The banks.** `cover` is now the share of the ground under a bank. The edge is that quantile of `airNoise`'s red channel, measured from the texture (`FOG.lumps`; the test measures 60,000 points against it to 0.012). Cover 1 leaves no gap and cover 0 no bank; the mean bank is within 0.04 of the cover asked for.
- **The fault the previous session stopped at was the banks, not the distance.** Measured in software GL (Pelara `u1:mw:0:2`, the tundra site, eye 8 m, pitch −0.3), on main:
  - The planet program hands the march the right distance for near ground: log2 radii −19.2 at 11 m, −17.9 at 27 m and −14.6 at 275 m, matching the geometry. The "−8" read before was a mis-read, and the clear air and cloud over near ground are right on main.
  - The fog was missing because the eye stood in a gap of the banks, with `airNoise` signed and "full cover" a fixed edge. Ground 26 m off let through 1.00 under fog of 20 per km.
  - Now it lets through 0.61 (τ 0.49 over the layer's share of that path), and at cover 0.6 the eye's gap is one of the 40 % left clear.
- Cost: nothing where there is no fog (one branch). Where there is, a sample reads one or two noises for the bank, two coarse cloud taps along the sun and a dozen arithmetic operations for the two-stream.
- Pictures: software GL only, for the lane's eyes. The pairs at dawn from 8 m, 60 m and 300 m, without and with fog from the same camera, are the views `dawn-<h>m-clear` and `dawn-<h>m-fog` of `scripts/lib/cloud-shots.mjs`. They show a dense fog in banks over seven tenths of the open tundra, the sun 3° up toward the camera. A view's `fog` now reaches the page (`scripts/astra-clouds-shots.mjs`). They are for the owner's GPU (the lane's PICTURE REQUEST on #2900).
