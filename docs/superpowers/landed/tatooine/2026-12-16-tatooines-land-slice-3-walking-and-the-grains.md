# Tatooine's land, slice 3: walking, and the sand and rock grains

**Tatooine's land, slice 3** (2026-12-16, `claude/tatooine-walk-grains`, #3253). This answers the owner's "I wanna see us walking on the terrain and the sand and rock grains being photorealistic" (#3001, 7780491624).

- **Walking.** `?walk=1`, or `F` to switch with flight.
  - The eye is at 1.7 m. The pace is 1.4 m/s, or 5 m/s running, slower uphill.
  - On any slope steeper than 32° the walker slides.
  - The eye bobs with the stride, and the pointer is locked.
- **Scanned surfaces.** The assets lane's CC0 sets go into WebGL2 texture arrays, by class.
  - Each pixel blends its two strongest classes by height.
  - Each scan is calibrated to its class's albedo, and its occlusion is divided by its own mean, so the ground holds its albedo at any distance.
  - Anti-tiling: each scan is also read turned and rescaled, mixed in by noise.
  - Cliffs are mapped triplanar.
- **Sand.**
  - Ripples 8–15 cm apart, curved and broken, with darker troughs.
  - Grainflow on slip faces.
  - Each face's angle and toe vary along the crest.
- **Props.** `props.js` places the homestead, vaporators, sandcrawler, Mos Espa houses, boulders and talus, and names every credited file. `propsDraw.js` instances each model in two tiers.
- **Proof addresses.** `?pin=`, `?t=` and `?after=` run on world time. The crest mask goes to the light lane's `setCrests`.

| Checked | |
| --- | --- |
| `src/tatooine` tests at merge | 167 |
| `npm test` here | 36,555 passed. Five load timeouts outside Tatooine pass alone, 100 of 100. |
| Budget | `glsl-sites` 678 (+2, the scanned surfaces) |
| Pictures | software GL on #3001: 7783049365 and 7784022577 |

Fixed on the way:
- a material shared between meshes got the air twice;
- React's double mount put two worlds on one canvas;
- ripples curled into loops, then lay as ploughed stripes;
- the ground darkened at a distance by its scans' mean occlusion.
