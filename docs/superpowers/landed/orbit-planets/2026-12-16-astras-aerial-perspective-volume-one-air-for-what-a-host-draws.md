# Astra's aerial-perspective volume: one air for what a host draws

**Astra's aerial-perspective volume: one air for what a host draws** (2026-12-16, `claude/astra-air-volume`). This is Astra's side of the design's fourth step, one air for everything in the frame (`docs/superpowers/specs/2026-12-16-one-planet-from-orbit-to-standing-design.md`, the air lane's).

- **Why.** Astra veils its own ground in its march, before its film. The site's ship, props and landmarks are drawn later by their own materials and fogged by a closed form of their own (`flight/aerial.js`): two airs in one frame, so a far landmark could not fade into the haze of the hill it stands on. A ship in a cloud was not veiled by the cloud at all.
- **What.** `src/astra/airvolume.js` is Hillaire's aerial-perspective volume (EGSR 2020), filled by `cloudpass.js` when a host asks (`renderer(canvas, { air: true })`; nothing changes otherwise).
  - It has 32 × 32 rays across the screen and 32 distances along each, 8 m to 40 km by their logarithm.
  - Every cell is the ground's own march to its distance (air, cloud, fog, what falls), held steady (`airSteady`: no jitter; there are too few cells for frames to average it).
  - It is laid out as two half-float atlases of 256 × 128: the glow in Astra's light before its film, and what comes through.
  - `view.air` gives `{ glow, through, exposure }`, and a host's shader reads it with `airReadGLSL`'s `astraAirAt(uv, metres)`.
- **Measured** in software GL (Pelara `u1:mw:0:2`, the tundra site, eye 300 m, pitch −0.12, sun 20° up): the volume read at a ground pixel's own distance against that pixel's resolved air.
  - Through agrees to the third digit from 560 m to 10 km (at 3.1 km, 0.969/0.950/0.904 against 0.968/0.950/0.904).
  - The glow agrees within 1 to 7 % (at 10 km, 0.0232/0.0425/0.0755 against 0.0229/0.0417/0.0739).
- **Cost.** There is one more program and 32,768 marches a frame (the ground's are W × H / 16: about 130,000 at 1080p), each to its own distance, with its steps where the path is. It is not yet timed on a chip: that is in the lane's PICTURE REQUEST.
- **The materials' side.** `src/lib/three/house.js`'s `look.air` reads a volume when `air({ volume, view })` gives one (`lookAirAt`, on the light after `opaque_fragment` and before three's film, in place of the closed form, which stands while none is given).
  - `src/components/expanse/flight/aerial.js`'s `volumeOf` maps Astra's volume to it. It carries the glow across the two films: three's ACES (Hill's fit, after exposure / 0.6) at `FILM_MATCH` (2.07, fitted in the test) × y is Astra's (Narkowicz's) at y, for a grey, within 4 % from a dark grey to twice white.
  - `src/astra/tests/air-volume.mjs` holds the house look's read to Astra's layout.
- **Left.** The call site, the coordinator's to agree: the hosted flight asks Astra for the volume (`hosted/astra.js`: `renderer(…, { air: true })`) and gives it to the house look each frame (`house.air({ volume: volumeOf(view.air, exposure), view: [w, h] })`).
