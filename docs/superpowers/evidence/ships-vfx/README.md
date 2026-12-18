# Ships, animations and VFX: evidence

The numbers and pictures behind the ships-and-effects lane’s claims (desktop account, December 2026). The pictures for the owner are frames from the game on the RTX 5090 at 3840×2160 Ultra, posted on the coordination issue. The frames here are the lane’s own notes: an effect’s shader drawn alone, beside what it replaces.

| file | what it shows |
| --- | --- |
| `2026-12-17-tunnel-noise-vs-houdini.jpg` | hyperspace’s tunnel at 2.4 s in, the tunnel’s own shader on the RTX 5090 (1920×1080, `scripts/preview/hyperspace-tunnel.html`). Left: today’s walls from noise. Right: the walls from the Houdini Pyro solve (`scripts/houdini/ships/hyperspace_bake.py`, a 256 cube, 48 frames at 0.025 on the GPU solver), marched 24 steps out through the shell. |

## Houdini 22 volumetric tunnel and near-wall detail (`final3` and `detail-128`)

Baked in Houdini `22.0.508` with `scripts/houdini/ships/hyperspace_bake.py` (`Pyro Solver SOP (gpu)`, `frames: 36`, `voxel: 0.02`, `seed: 7`, vector-VDB swirl `v` converted via `convertvdb` and `vdbvectormerge`) and `scripts/houdini/ships/hyperspace_detail.py` (`seed: 7`), then packed to lossless WebP via `scripts/ships/hyperspace-pack.mjs` and tracked in `src/data/galaxyAssets.json` (tier `bake`).

### Tunnel volume (`final3`: `public/hyperspace/tunnel-128.json` and `public/hyperspace/tunnel-256.json`)

- **Geometry and period**: `period: 24.0` tube radii across `segments: 4` (`rhoIn: 0.5`, `rhoOut: 1.2`, `metres.unit: 100.0` m matching `src/components/hyperspace3d/tunnelStage.js`’s `BLUE_SIZE`).
- **Radial self-shadowing (`tau`)**: optical depth `tau` is accumulated outward along `rho` (`np.cumsum(D, axis=0) * dr - 0.5 * D * dr`) and calibrated so `kappa * quantile(tau[-1], 0.85) = 2.0`, yielding `kappa: 19.956` and `light = D * (exp(-kappa * tau) + 0.12)` so inner cloud crests shadow outer folds.
- **`tunnel-128`**: `size: 128` (`cols: 16`, `rows: 8`), `densityMax: 0.6632182598114014`, `lightMax: 0.3965190649032593`; `public/hyperspace/tunnel-128.webp` is 2048×1024 px, 2,872,708 bytes, R2 hash `02328b7a26d5`.
- **`tunnel-256`**: `size: 256` (`cols: 16`, `rows: 16`), `densityMax: 0.6713817119598389`, `lightMax: 0.4107579290866852`; `public/hyperspace/tunnel-256.webp` is 4096×4096 px, 18,305,854 bytes, R2 hash `cc5cbe2e2516`.

### Near-wall detail (`public/hyperspace/detail-128.json`)

- **Periodic block**: `size: 128` (`cols: 16`, `rows: 8`), `top: 1.0`, `mean: 0.47485148906707764`, `rawMean: 0.47485148906707764`; `public/hyperspace/detail-128.webp` is 2048×1024 px, 1,353,126 bytes, R2 hash `5907689f5370`.

### Browser verification on RTX 5090 (`after-v2`, 2026-12-18)

Captured with `scripts/ships/jump-shot.mjs` against the Vite dev server on ANGLE NVIDIA GeForce RTX 5090 (Direct3D11) with `final3` (`tunnel-256.webp` / `tunnel-128.webp`) and `detail-128.webp` served from `assets.tilakpatell.com`:

- **Front-door Falcon cockpit (`--cockpit falcon`, Ultra, 1920×1080, 60 fps)**: tunnel blue share `58 %` at `2450 ms`, `56 %` at `2750 ms`; Chewie clears the console before jump, left hull collar connects cleanly, recessed CRTs stay live, and electric-blue bounce bathes the cabin.
- **Front-door X-wing cockpit (`--cockpit xwing`, Ultra, 1920×1080, 60 fps)**: tunnel blue share `62 %` at `2450 ms`, `56 %` at `2750 ms`; weathered canopy frame and nose catch electric-blue hyperspace light with zero white streaks.
- **Universe map flown-Falcon jump (`--fly --ship falcon`, Ultra 1920×1080 & Low 1280×720, 60 fps)**: tunnel blue share `96 %` / `100 %` on Ultra and `97 %` / `100 %` on Low (same picture); steady Falcon glide inside volumetric walls, zero half-second black gap, radial flash with streaks legible, organic cloud-warped exit.
- **4K Ultra frame timing (`--fly --ship falcon --times`, 3840×2160)**: `13.6 ms` median, `13.9 ms` p95 inside the tunnel (`0` frames over `33 ms` once inside the steady 4K volume march after initial carried-ship warm-up).
