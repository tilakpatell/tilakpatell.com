# Handoff: Tatooine in Houdini (16 Dec 2026)

This picks up the Tatooine land work from the MacBook session. It covers the state, how to run everything on the desktop (RTX 5090, 194 GB), and what's next, in order. It's honest about what still looks wrong.

## Where things are

| What | Where |
|---|---|
| Scripts | `scripts/houdini/tatooine/` on branch `claude/houdini-terrain` (this PR) |
| Region bake, 24 576 m at 4097² (6 m) | branch `claude/houdini-terrain-out`, `astra/houdini/tatooine-region/` |
| Hero tile, canyon, 2048 m at 1 m, with 441 k rocks | same branch, `astra/houdini/tatooine-hero-3750-3300/` |
| Renders: every version so far, worst to latest | same branch, `astra/houdini/renders/` |
| Runner check | `houdini-doctor.yml` (merged, #3264); `scripts/houdini/README.md` sets a machine up |
| Scans (Poly Haven, CC0, about 650 MB) | not in git: `fetch_scans.py` downloads them and checks the MD5s |

The binaries on `claude/houdini-terrain-out` should go to R2 under `astra/houdini/<id>/`. The orchestrator holds the bucket keys.

## Running it on the desktop (Windows)

1. Install Houdini 22.0 Production Build with Houdini Launcher. Use the Education licence and open Houdini once. Then follow `scripts/houdini/README.md`:
   - set up houdini-mcp;
   - add the `houdini` label to the `tilak-gpu` runner;
   - run `gh workflow run houdini-doctor.yml -f machine=windows`, which must show five checks passing.
2. Fetch the scans:
   ```
   "C:\Program Files\Side Effects Software\Houdini 22.0.508\bin\hython.exe" scripts\houdini\tatooine\fetch_scans.py
   ```
   They go to `%USERPROFILE%\houdini-terrain\{textures,rocks}`, which the renderer expects.
3. Run the pipeline, with `hython` meaning the path above:
   ```
   hython tatooine_region.py --n 4097 --out OUT\region --iters 15         # about 25 min on the Mac; the erosion runs on the GPU (OpenCL)
   hython relief.py OUT\region                                              # shaded relief (on Windows it writes PNG, not JPG)
   hython hero_tile.py OUT\region --cx 3750 --cz 3300 --out OUT\hero_canyon # the 1 m canyon tile plus its rocks, about 1 min
   hython render_views.py OUT\region --hero OUT\hero_canyon --name canyon --cam 3300,2600,45 --look 3936,3864,40 --focal 28 --sun 210,32 --res 3840x2160 --spp 256 --engine xpu
   hython render_views.py OUT\region --hero OUT\hero_canyon --name eye    --cam 3560,3120,1.7 --look 3936,3864,25 --focal 24 --sun 210,32 --res 3840x2160 --spp 256 --engine xpu
   ```
   Camera and sun positions are in the region's frame: x east, z north, metres. `--sun` is azimuth clockwise from north, then altitude.

   On the Mac's CPU, a 1280×720 render with 32 samples takes 2 to 6 minutes. Karma XPU on the 5090 should be many times faster, but I haven't measured it.

## What's done

- **Region (`tatooine_region.py`)** follows the land lane's frame (`REGION` 24576, centred, x east, z north). Its provinces:
  - the Jundland plateau in two caprock tiers, over hard and soft beds;
  - mesas and buttes;
  - a dendritic canyon system with stepped walls and slot notches;
  - the reg, with washes and fans;
  - the chott, flat to centimetres;
  - badlands;
  - the dune sea's floor;
  - Mos Eisley's pad (-1600, 2600) and the homestead's pit (3000, -3600).

  It outputs a float32 EXR plus ten masks and `meta.json`, which load with `scripts/stamps/houdini.mjs` (checked).
- **Hero tile (`hero_tile.py`)** works at 1 m:
  - bicubic from the bake;
  - thin bedding ledges, joints and rock roughness;
  - braided washes;
  - Houdini thermal erosion (talus at 34°);
  - rills along every slope's fall line, talus rubble, and pavement relief;
  - the scatter, 441 k rocks: blocks under the cliffs, talus, bench rocks, floor cobbles.
- **Renderer (`render_views.py`)** uses Karma and only scanned surfaces:
  - walls: `cliff_side` triplanar at 7 m and 17 m, tinted per bed by the strata strip;
  - caps: `rock_06`;
  - reg: `gravelly_sand`;
  - washes: `sandy_gravel_02`;
  - sand: `dense_sand`;
  - chott crust: `dry_ground_01`, bleached;
  - true displacement from the scans' height maps;
  - rocks: Namaqualand boulder scans through a USD PointInstancer, plus pebble pavement around the camera;
  - sky: physical sky with dusty air, twin suns (the second at 15%, 4.5° off, 4300 K);
  - OIDN denoising, auto exposure, and the ACES 2.0 view.

## What still looks wrong (the owner's verdict: "needs a lot of work")

1. **Smooth forms from the 6 m erosion.**
   - Debris cones and smooth slopes are visible, along with vertical fluting and spiky "teeth" on some rims.
   - The hero tile hides part of this with rills, rubble and rocks, but only inside its 2 km.
   - Fix: rebuild the region at 8192² (3 m) on the desktop, re-tune the erosion there, and run the hero-tile detail pass over every hero tile.
2. **Heightfield Erode 3.0 problems in 22.0.508:**
   - **Its mask layers are ignored.** A mask of 0 or 1 gives an identical result, so passes are blended in numpy instead. Worth one more look: perhaps layers have to come from `heightfield_layer`.
   - **It diverges at a 1 m cell**, and also at 6 m when the heights are scaled up. The hero tile uses `heightfield_erode_thermal`, which is stable.
   - Test at 3 m on a crop before the 8192² run. `hero_tile.py` already has a divergence guard; copy it into `tatooine_region.py`.
3. **Colour and light are not yet held to photographs.**
   - Rock and ground still run too orange and saturated next to Tozeur's and Matmata's sandstone, and the sky is too deep a blue.
   - Next: get CC-licensed reference photos (Mides, Tozeur, Matmata, Ksar Ouled Soltane, Chott el Djerid) and compare side by side from the same viewpoints.
   - Tune albedo, the sky's Mie, the sun angle, the exposure and the grade to them.
   - The lighting research (RDR2, Hillaire's sky, Frostbite), for Karma:
     - **Sun:** 0.53° across; 15–35° high for form, 3–10° for golden hour.
     - **Dusty air:** Mie extinction about 0.196 per km, which gives 20 km visibility. In this script that's `--mie` around 1.4e-4 to 2.2e-4, tuned by eye: mesas 10 km away should keep about 38% of their contrast.
     - **Atmosphere settings:** phase 0.75, scale height 1.5–3 km, ground albedo 0.35.
     - **Albedo (linear):**

       | Surface | Albedo |
       |---|---|
       | Buff sandstone | 0.45 / 0.36 / 0.25 |
       | Dry sand | 0.30–0.45 |
       | Varnished gravel | 0.12–0.25 |
       | Salt | 0.6–0.8 |
       | Damp ground | 0.5–0.6 × dry |

     - **Render settings:** diffuse bounces 3–4 (sand lights the canyon walls); 1024–2048 samples on XPU for finals.
     - **Tone mapping:** ACES 2.0 or AgX, not ACES 1.
     - **Twin suns:** the second at 10–20%, 2–6° off and warmer, with a slightly larger angle.
4. **Only one hero tile so far.** The orchestrator also asked for the homestead surroundings and the dune field edge, each 2048 m at 1 m.
5. **The dunes are the land lane's**, from its wind solver. The region gives the floor and `wind.png`; the renders show a bare sand-sea floor.
6. **The full 24 km Karma views use one 1 m tile, the 6 m region around it, and a 24 m far mesh.** On the desktop, make the 6 m tier wider and turn on displacement there too.

## Next steps, in order

1. Set up the desktop, then run the doctor workflow on `windows` until it's green.
2. Calibrate against reference photos: build a side-by-side sheet first, then tune the colour and light.
3. Region at 8192² (3 m) with the erosion re-tuned (crop test first), plus the rills and rubble pass at region scale.
4. The other two hero tiles, then 3840×2160 XPU renders (canyon, eye level on the floor, the chott with the mesas behind), each beside a photo.
5. Hand the masks, `scatter.npz` and the hero tiles to the land lane (`tatooineGround`, class masks) and the assets lane (rock placement). Ask the orchestrator to move the binaries to R2.
