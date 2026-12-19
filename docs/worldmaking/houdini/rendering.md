# Rendering with Karma XPU and husk

Part of [Houdini, step by step](README.md). How a frame is made: a small render layer over the stage, `husk` with Karma XPU on the card, a beauty pass and a depth pass, aerial perspective and the camera’s response applied after, no denoiser, and a judging sheet. Then how long it takes, how much memory, and a checklist for when a picture looks like wax. References are to `scripts/houdini/world/stage/` on `claude/tatooine-stage-tools` unless said.

**Where it stands, 17 December.** Every setting here has rendered frames that were looked at: the scene lane’s `ground`, `walk`, `wall` and `far` frames, the sky’s calibration frames and the surfaces lane’s rig. The pipeline is **proven**; what it shows is not yet photoreal ([the last test](../the-last-test.md)).

Karma is Houdini’s renderer. **XPU** is the version that runs on the card and the processor together; on this PC almost all of it runs on the RTX 5090. **`husk`** is the program that renders a USD stage without the Houdini window.

## The command (proven)

`render.py` builds it (`render.py:429`):

```
husk --renderer BRAY_HdKarmaXPU --settings /Render/frame --pixel-samples 64 \
     --frame 1 --frame-count 1 --output frame.exr --verbose 2 --make-output-path  render.usda
```

with, in the environment (`render.py:444`): `HOUDINI_MAXTHREADS=4` and the other thread variables, and **`KARMA_XPU_DISABLE_EMBREE_DEVICE=1`**, started below normal priority and through `take_place.py` ([running](running.md)). Its normal use:

```
python render.py walk noon                                   # a working frame, 960 x 540 at 64 samples
python render.py walk noon --judge --crop 0.4,0.6,0.2 --pair # a 100% window of the 3840 x 2160 frame at 512, two seeds
python render.py walk noon --off weathering                  # leave a part out, by its name in layers.json
```

Two flags that each cost a day:

- **`--frame 1 --frame-count 1`.** Without them, Houdini 22’s `husk` renders every frame for which the USD stores time samples. A stage with an animated camera or a velocity rendered a sequence where a still was asked.
- **`KARMA_XPU_DISABLE_EMBREE_DEVICE=1`.** Karma XPU has two devices: the card (OptiX) and the processor (Embree). When the card was full with another lane’s job, it handed the whole frame to the processor, which took the processor from everyone for many minutes. With the variable set, the frame waits for the card or fails, and the queue sees it.

No job longer than 45 minutes; split a long one into crops.

## The render layer (proven)

`render.py:45` (`top_layer`) writes the frame’s own `render.usda`: the stage as a sublayer, the sky’s variant (`morning`, `noon`, `sunset`), and a `RenderSettings` prim:

| setting | value | why |
| --- | --- | --- |
| `camera` | `/World/Cameras/<shot>` | |
| `resolution` | 960 × 540 working, 3840 × 2160 judged | |
| `karma:global:diffuselimit` | 4 | light bouncing between canyon walls (the reason for 4 rather than another number is not written down) |
| `karma:global:volumelimit` | 2 | |
| `karma:global:reflectlimit` | 6 | |
| `karma:global:colorlimit` | 1000 | the default, 10, clips sunlit sand even with the −13 exposure ([sky](sky.md)) and darkens the frame |
| `karma:global:randomseed` | 1, 2 for a pair | two seeds tell noise from detail (below) |
| `dataWindowNDC` | a crop of the frame | a 100% window of the 4K frame at a fraction of the time |

**Two passes**, as `RenderVar`s on one `RenderProduct`:

- **Beauty**: LPE `C.*[LO]`, `color4f`. A light path expression: every path from the camera ending on a light or an emissive object. **What failed**: the sky lane’s first beauty written beside a depth pass came out black; with the beauty as this LPE it works.
- **Depth**: `Pz`, raw, float, with nothing else set. **What failed**: with Karma’s extra settings for it set, the depth came out as zeros.

## Samples and noise (proven)

- **64 samples a pixel** for working frames at 960 × 540; **512** for judged 3840 × 2160 frames (`render.py`, defaults). The rig used 128 for its 4K frames.
- **No denoiser on a judged frame.** A denoiser’s job is to smooth what looks like noise, and on sand and broken rock what looks like noise is the grains and edges being judged. `--denoise` runs Houdini’s `idenoise.exe` and writes `frame-denoised.png` beside the frame, for comparison only (`render.py:484`).
- **Noise against detail**: render the same frame with two seeds. What the two share is the scene; what differs is noise. The judge’s fine-detail measure counts only the shared part (`metrics.py:83`, `cross_fine_share`; `tile_detail` with `pair`). So a noisy frame is not taken for a detailed one.

## After the render: development (proven)

`render.py:251` (`develop`), in this order:

1. read `frame.exr` and divide by 2^−13, to absolute cd/m² ([sky](sky.md));
2. apply aerial perspective by the depth pass: L = L_land × T + L_air, from the sky lane’s tables for the camera’s height (`sky/apply_aerial.py`);
3. the camera’s response: white balance from 5,500 K, an incident meter on the setting’s level illuminance, the photographic shoulder, sRGB (`sky/camera.py`);
4. `frame.png`. With `--ev` a second exposure is written beside it (`frame-ev-1.5.png`), and with no air (`frame-noair.png`) to see what the air does.

The script stops if the camera’s response is missing, rather than writing an undeveloped frame that someone might judge.

## Judging (proven as a tool)

`judge.py` makes one sheet a shot: our frame beside photographs of a real place of that kind (`M/refs/<shot>/`, credited), four crops at 100% (near ground, both sides, middle distance), and numbers that help the eye:

- **flat share**: the share of ground-and-rock tiles whose fine contrast (high-passed luminance spread over mean) is under 0.02, with the sky masked by depth. **Over 15% fails** (`metrics.py:101`, `FLAT_LIMIT`). The photographs are measured the same way on the sheet.
- the fine-detail share and the slope of the image spectrum, for ours and the photographs;
- a photograph is never enlarged to the frame’s width: that would soften it and let a soft frame pass (`judge.py:30`).

The numbers help; the eye decides.

## Minutes a frame and memory (proven, from `husk.log` and `M/notes/machine.md`)

| frame | samples | time | peak host memory | note |
| --- | --- | --- | --- | --- |
| 960 × 540, the canyon with stand-ins | 64 | 21.8 to 40.3 s (7 to 25 s of it loading) | 2.15 to 2.21 GiB | the working frame |
| the same, PC busy | 64 | 113 s | | `far-noon-gate`, during another lane’s bake |
| 960 × 540, the sky lane’s shot | 64 | 10.9 s | | small stage |
| 960 × 540, the surfaces rig | 64 | about 75 s | | a 6 m displaced patch at 2 cm |
| 3840 × 2160 crop with 575,000 sand grains | 64 | 19.8 s render | | shutter 1/250 s |
| 3840 × 2160 trivial test | 16 | 25 s | 3.89 GiB | the licence test |
| a full stage at 3840 × 2160 | 512 | not yet measured | 81 GB seen once | one render at 09:56 held 81 GB of the PC’s memory |

Seen in passing, not yet tied to a cause: the 81 GB render. A guess, untested: dicing a displaced 2 km mesh to a pixel everywhere it is seen, including the far land. Set dicing quality lower on far geometry, and check memory with a 960 × 540 frame before a 4K one.

On the card: the velocity-blurred grains at 1/30 s took 22 GB; nothing else on 17 December came close to its 32 GB.

## Why does it look like wax? A checklist

Every frame of 16 December looked like wax or clay. These were the causes found, in the order to check them:

1. **Is the real material on it?** Print the bound material of a mesh in view ([putting it together](usd.md)). A plain stand-in colour above the real materials was the main cause.
2. **Is the geometry fine enough?** A 1 m height-field mesh under a low camera gives smooth slopes and staircase cliffs. Faces near a camera must be 10 cm or smaller; cliffs near a camera must be meshes ([cliffs and rock](rock.md)).
3. **Is displacement on, and big enough?** `truedisplace` 1, `dicingquality` 1, the bound named `displacebound` and large enough ([materials](materials.md)). Render a crop at 100%: grains should cast shadows.
4. **Is the relief real or blended away?** A soft `hextiledimage` blend (falloff contrast under 1) halves relief in bands; a cross-fade between surfaces does the same at every border.
5. **Is the colour flat?** A scan’s colour pulled to one grey loses grain-to-grain variation. Albedo must vary at the grain.
6. **Was it denoised?** A denoiser smooths grains.
7. **Is the light right?** A sun 30 times too dim (`normalize` mixed up) or a frame 200 times too dark (no −13 exposure) leaves the sky to light everything, which flattens all relief. Render the calibration balls.
8. **Is the sun across the view?** A sun behind the camera or along ripple crests hides relief, in a photograph too. Low suns across the view show it best.
9. **Is the camera looking at what you think?** Trace the camera’s rays to the land: several rounds judged rock outside the meshed box.
10. **Is the texture new?** A stale `.rat` beside a rewritten texture may keep the old one ([putting it together](usd.md)).

## For another world

Nothing here is particular to Tatooine except the sky’s variants. Snow and ice will want more diffuse bounces and subsurface scattering, both untried here and both slower: measure a 960 × 540 frame first. Night cities need many lights: test the sample count against noise with the two-seed pair before a 4K frame.
