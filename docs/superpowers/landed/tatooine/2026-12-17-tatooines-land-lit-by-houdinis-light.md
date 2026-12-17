# Tatooine's land lit by Houdini's light

**Tatooine's land, its light** (2026-12-17, `claude/tatooine-light-maps`, #3294). `land.json` said `light: false, horizon: false`, so the ground's sky occlusion and `horizon.js`'s sun shadowing got nothing.

- **Baked from the height the game draws.** `light_data.py --game public/tatooine/land` reads `height.bin` (Houdini's region after despiking, the tent and the dunes) and bakes sky visibility, occlusion at 2 m and at 50 m and the eight horizon angles on it, so a shadow falls where the drawn ground stands. A patch's own maps were baked on its 6 m height without the dunes.
- **Packed for the game.** `scripts/tatooine/light.mjs` packs them on the class grid (`bake/lightMaps.js`, tested; `bake.mjs` uses the same packer) as `light.bin` and `horizon.bin`, and turns both flags on. After any new `bake.mjs` run, both steps run again.

| Measured | |
| --- | --- |
| Bake | 2049² heights in about 20 s (numba, 16 cores) |
| Sky seen | 0.946 on average, 0.42 at the 1st percentile |
| Horizon | 6.6° on average, 85.5° at the highest (the bytes stop at 80°) |
| Frames, 5090 at 3840 × 2160 Ultra, low sun | canyon at 100 m: mean change 6.9 of 255; the reg at 1 km: 2.1; the canyon mouth at 60 m: 37.9, its floor now in the walls' shadow |

The frames, before and after: `https://assets.tilakpatell.com/astra/houdini/tatooine-light-maps-20261217/` (`sheet.jpg`, `before/`, `after/`). The scanned surfaces did not load in either run, so the ground is the plain material.

Left:
- the light maps sit on the class grid's samples, which the shader reads as texel centres: about 12 m out, half a class texel;
- the scanned surfaces did not load in `tatooine-shots.mjs` on this desktop, the same in both runs.
