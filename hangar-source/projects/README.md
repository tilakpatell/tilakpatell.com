# Projects station: hand-over source

The station built as a stand-alone browser page: a hangar bay, a promenade, four project bays, an observation deck and a hull around them. It is here as it stands, for the site's lanes to adapt. Nothing in it follows the site's structure or rules, and nothing on `main` imports it.

The published reference for the look is the artifact at https://claude.ai/artifact/WkES8gZL4DFps7qGCwdSyV. Renders of every room are in `shots/`.

## Run it

Serve `station/` with any static server and open `index.html`. There is no build step.

```bash
npx serve hangar-source/projects/station
```

- three.js **r170**, loaded from `cdn.jsdelivr.net/npm/three@0.170.0` through the import map in `index.html`. ES modules, **WebGL2 only**.
- The ship loader in `js/main.js` (`loadShip`) first asks for `/_blob/…`, which exists only on the artifact host, then falls back to `assets/ship.glb`. Locally that logs one 404 and carries on.
- `window.__Q = 'low' | 'medium' | 'high' | 'ultra'` before load forces a preset. `window.__station` exposes `ready`, `goTo(id, instant)`, `view`, `orbit`, `hots`, `use`, `setQuality`, `frames` for scripted checks.

`tools/shots.mjs` and `tools/test.mjs` are the Playwright scripts that took the renders and ran the behaviour test. They hold paths from the machine they were written on (`ROOT`, `NM`) and route the CDN to a local `node_modules/three`; change those before use.

## Files

| file | what it holds |
| --- | --- |
| `index.html` | HUD shell, styles, import map |
| `js/data.js` | **All portfolio content**: the seven stops, their text, links, camera positions. Apart from geometry. |
| `js/kit.js` | The reusable kit: shader patches, `Planar` (floor reflection), `Zone`, `Builder` (geometry batching), `mesh`, `glow`, `screenMat`, `hot` (interaction boxes), `makeLib` (material library, incl. the per-room sets in `L.rm`) |
| `js/tex.js` | `PBR` canvas painter and the hangar, hull and general textures |
| `js/tex2.js` | Per-room textures (terrazzo, fluted, PCB, moulded, slats, planks, raised floor, mesh, stud, hex felt, stone, carbon, ceiling, detail layer) |
| `js/world.js` | Sky, planet, hangar, promenade, bay shells, deck shell, walk bounds |
| `js/exterior.js` | Hull cladding around the room boxes, ring, tanks, engines, solar wing, dish, nav lights |
| `js/dress.js` | Set dressing per room (rails, benches, mural, prints, cable trays, whiteboard, desk, telescope) |
| `js/exhibits.js` | The exhibits in each bay and on the deck, their animated screens, and each room's light rig |
| `js/interact.js` | Hangar consoles, ship inspection, floating markers |
| `js/main.js` | Renderer, presets, texture generation order, zones, probes, light pool, post chain, camera (fly, walk, orbit), input, HUD wiring |

`kit.js`, `tex.js` and `tex2.js` take what they are given and return objects. `world.js`, `dress.js`, `exhibits.js`, `exterior.js` and `interact.js` take a `ctx` (`{ L, T, zones, blocks, hots, act, … }`) built in `main.js`. Only `main.js` touches the page.

## Units and room boxes

Metres, Y up. Boxes are `[min] – [max]`, from the `Zone` definitions in `main.js`.

| room | box |
| --- | --- |
| hangar | `[-22, 0, -30] – [22, 16, 30]`, door field on the −z face, apron out to z −36 |
| promenade | `[23, 0, 8] – [74, 5, 16]` |
| bay A (Game Boy), bay B (open source) | `[cx−8, 0, −6] – [cx+8, 6.5, 7.4]`, cx = 36 and 58, windows on −z |
| bay C (GPU), bay D (Devspace) | `[cx−8, 0, 16.6] – [cx+8, 6.5, 30]`, cx = 36 and 58, built rotated π |
| observation deck | `[74, 0, −2] – [100, 8, 26]`, glass on +x and −z |
| exterior | hull follows the boxes above; orbit target `(34, 5, 0)` |

## Where everything came from

- **Textures: all procedural**, painted on 2D canvases at load by `tex.js` and `tex2.js`. No image files. Each painter writes albedo, normal (from a painted height field), roughness and metalness. They are **deterministic**: every painter takes a seed and uses a seeded generator.
- **Sizes drawn** (`S` = preset `tex`): room, wall, floor and hull-plating maps at `S` (1024; 512 on Low); brushed metal, paint, grate, crate, ceiling, solar, foil at `S/2`; hangar deck at preset `deck` (2048 on Ultra, else 1024, 512 on Low); shared detail layer 512; fabric 256. Nothing is drawn at 4K yet; the painters scale by `S`, so 4096 is a parameter change plus load time.
- **Ship**: `assets/ship.glb`, generated with Meshy text-to-3D on the owner's account, textures recompressed to JPEG. A stand-in on the site, which has its own ships.
- **Fonts**: Google Fonts, linked in `index.html`; also used when painting screens and decals.
- Screen content that is illustrative, not real data: the flamegraph names, Bose log lines, AWS bars, CUDA code and terminal output, the diffs in the bay B prints, the whiteboard notes.

## What makes the look, and what needs a twin on a node/WebGPU path

Everything below is WebGL-only as written.

| effect | where | how |
| --- | --- | --- |
| Box-projected reflection probe per room | `kit.js` `compileHook`, define `BOX_ENV`; probes in `main.js` (`captureProbes`) | One 256² half-float cube per zone, captured once at load, PMREM-filtered. The env lookup direction is corrected against the zone's box (`uBoxMin/uBoxMax/uProbePos`) by an `onBeforeCompile` patch on every standard/physical material. The exterior probe is captured with all rooms hidden (sky only). |
| Planar floor reflection | `kit.js` `Planar`, define `USE_PLANAR` | Mirrored camera with an oblique clip plane renders to a mip-mapped half-float target at preset `planar` × screen size; floors (`userData.planar`) sample it in screen space, blurred by roughness via mip level, and are hidden while it renders. One plane at y = 0 for the whole station. |
| Detail layer | `kit.js`, define `USE_DETAIL`, `NORMAL_CHUNK` | A shared 512² map (RG normal, B roughness) blended over every normal-mapped material at a higher tiling: `uDetail = [uvScale, normalStrength, roughStrength]`. Patches `normal_fragment_maps` and `roughnessmap_fragment`. |
| World-anchored UVs | `kit.js` `Builder._push` | Walls and ceilings (`userData.worldUV`) get UVs from world position so the 2 m modules line up across boxes. Geometry-time, not a shader. |
| Light pool | `main.js` `setupLights`, `applyRig` | One directional sun (intensity 11, static shadow map, `autoUpdate` off, bounds x[−58,103] y[−8,35] z[−40,33]) plus **4 shadowed spots and 4 points** that are re-aimed and re-coloured from the current zone's `rig` with a fade. Exposure is per zone. |
| Post chain | `main.js` `buildComposer` | `EffectComposer` on a half-float target with MSAA → `RenderPass` → clamp (custom `ShaderPass`) → `GTAOPass` (radius .7, distanceExponent 1.3, thickness 1.4, scale 1.2, 12 samples, PD denoise) → `UnrealBloomPass` (.22, .6, 1.25) → `OutputPass` (ACES Filmic) → grade (custom `ShaderPass`). |
| Custom `ShaderMaterial`s | `world.js` | Star dome, planet, atmosphere halo, hangar door field, dust motes. |
| Screens | `kit.js` `screenMat` | Canvas textures on emissive basic materials, redrawn at a throttled rate. |

Things a port would miss:

- **The probes are baked once.** Anything that should not appear in reflections is pushed to `ctx.noProbe` (the ship, holograms) and hidden for the capture.
- **Materials are shared and patched once** (`patchStd`). A material made outside `makeLib` needs `userData.shared` or its own patch, or it renders without box projection and looks wrong next to its neighbours.
- **`userData.envI`** scales env intensity per material and is multiplied by the zone's `envIntensity` and the night-shift `dim` every frame. Dark rooms (bay B slats, bay C mesh, deck carbon) rely on it to read at all.
- **The floor reflection hides the floors** it is drawn for; forget that and it feeds back.
- **Tone mapping is in `OutputPass`**, not on the renderer's own output, because the chain is half-float linear until then. Bloom runs before it.
- **Exposure and bloom were tuned together** per room; changing one shows in the emissive strips and screens first.
- **Shadow cost**: the sun map is re-rendered only when something sunlit moves; spot shadows every frame when the spot maps are 1024 or more (Medium and up), every third frame on Low.

## Quality presets

From `PRESETS` in `main.js`:

| | dpr cap | sun map | spot maps | MSAA | GTAO | planar scale | textures | deck |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ultra | 2 | 4096 | 2048 | 4 | on | .75 | 1024 | 2048 |
| High | 1.5 | 4096 | 1024 | 4 | on | .5 | 1024 | 1024 |
| Medium | 1.25 | 2048 | 1024 | 2 | **off** | .5 | 1024 | 1024 |
| Low | 1 | 2048 | 512 | 0 | **off** | **off** | 512 | 512 |

This does **not** meet the site's rule that every level keeps every feature: Medium drops GTAO, Low drops GTAO and the planar reflection. Those need cheaper versions (half-resolution GTAO with fewer samples, a quarter-size planar target) instead of being switched off.

## What was and was not checked

- Every room and the exterior were rendered at High in close-up and overview (see `shots/`), and a scripted run exercised the 18 interactions, the night shift, the flight to the exterior, orbit and walk mode with no console errors.
- All of that ran on a **software renderer** (SwiftShader). There are no frame-rate numbers from a real GPU.
- Load is about 14 s there, most of it texture painting.
- Phones: layout checked at 390 × 844 with touch; performance on a phone not measured.
