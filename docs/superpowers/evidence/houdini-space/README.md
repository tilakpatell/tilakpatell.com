# Houdini space: the first nebula family

The design is [`../../specs/2026-12-16-houdini-space-design.md`](../../specs/2026-12-16-houdini-space-design.md).

- **`2026-12-16-before-after.jpg`.** On the left is today's nursery, the Cradle, close on Ultra (`../deep-space/nebula-cradle-close-ultra.jpg`, `main` before this lane). On the right is the pillar family, seed 1, natural colour. The left is fine turbulence everywhere. The right is the form Houdini adds: dust columns dark against the glow, with rims lit on the side facing the star.
- **`2026-12-16-pillars-{1,2,3}.jpg`.** Three seeds of the family, each in natural colour (Hα red, [O III] teal) and in Hubble's SHO palette. The seeds give two, three and four pillars, with their own leans, heights and globules.
- **`2026-12-16-pillars-1-meta.json`.** The seed's layout, the atlas scales and the Houdini version.

**How they were made:**

```
hython scripts/houdini/space/nebula_bake.py --seed <1|2|3> --res 256 --out <dir>
```

Houdini 22.0.508 cooked the network at 256³ in 4.3 to 5.8 s on the M3 Pro. Each preview is the 256³ atlas read back from its 8 bits and marched offline along −z, with emission and dust absorption (`nebula_lib.march`), then enlarged ×2. Behind the cloud is a glowing far wall. These are not frames from the site: the march does not read the bricks yet (the hook is with the deep-space lane on #3001).

**References:** Hubble's Pillars of Creation, M16 (ESA/Hubble heic1501a), and Webb's NIRCam view (ESA/Webb weic2216a). Two things are still short of them: the finer detail at the scale of the globules, and rims sharper and brighter against darker bodies.

## Pass 2: real advection, dust that scatters, the Carina family, and a 3D viewer

**What changed in the bake:**
- **Advection.** The warped lookup is gone. The dust and its distance field are now carried along a divergence-free curl-noise flow (two scales) by five semi-Lagrangian RK2 steps. Each step is a Volume Wrangle that does what Gas Advect does in a DOP.
- **Tip detail.** Fingers on the heads point at the star, each with a globule at its tip. Worley billows are finer at the heads.
- **Sharper fronts.** The skin is thinner (0.02 outside, 0.008 inside), the bodies darker (κ 14 toward the star), and the rims brighter (`facing²`).
- **Ragged edges.** The cloud now ends with a fade whose reach wanders with noise, so a brick never shows its box.
- **The Carina family** (`walls`) models Webb's Cosmic Cliffs (NGC 3324). The cloud is the back wall of a cavity the cluster blew, seen from inside the cavity. Its top is a ridged crest, its face carved into upright buttresses and gullies, and light from a cluster above the frame rakes down it. Towers with fingers stand out of the crest.

**What changed in the preview march:**
- The dust scatters starlight (single scattering, Henyey-Greenstein g = 0.55, albedo 0.6).
- The light is reddened by the dust it crossed (`lit ** (0.78, 1, 1.32)`), and extinction is taken per channel.
- The film curve is ACES.

**Pass 2 previews:** `2026-12-16-pass2-{pillars-1,pillars-2,pillars-3,walls-1,walls-2}.jpg`, the offline march, natural colour and SHO.

**Ultra, in 3D:** `2026-12-16-ultra-*.jpg`, 2048×1536, are frames from `scripts/houdini/space/viewer/` on the M3 Pro's GPU (WebGL 2 through ANGLE on Metal). Each frame:
- reads the 256³ brick through `src/lib/three/sliceAtlas.js`;
- uses a 256³ light volume worked out on the GPU (160 steps toward the cluster);
- marches 512 steps;
- adds the H II region's glow round the cloud;
- erodes the brick's thin edges with a tiling 64³ Worley detail volume (baked shape, tiled detail, the way Guerrilla's Nubis draws clouds).

A full frame takes 245 to 285 ms on the M3 Pro, so the viewer draws a half-size frame while the view moves and the full frame once it rests.

| file | view |
| --- | --- |
| `ultra-pillars-1-natural.jpg`, `ultra-pillars-1-hubble.jpg` | seed 1 from the front, in natural colour and in SHO |
| `ultra-pillars-1-side.jpg` | the same seed from 50° round, showing it is a volume rather than a card |
| `ultra-pillars-1-close.jpg` | close to the heads |
| `ultra-walls-1-hubble.jpg`, `ultra-walls-1-natural.jpg` | the crest of a Carina wall, framed low as Webb framed it |

**Still short of the photographs:**
- Up close, the pillar cores are smooth: the detail erodes only the edges, and Hubble shows structure through the bodies too.
- The towers on a Carina crest are rounded lumps, not Mystic Mountain's thin, tattered spires.
- A Carina wall seen whole is a block in space. It needs a bigger cloud round it, which in the site is the nebula itself.

## In the site: the Cradle with the pillars, at Ultra

These are frames from the live universe, `main` plus branch `claude/houdini-space-in-site`:
- **The page:** the dev server at `?quality=ultra&houdini=pillars-1#/universe`, at 3840×2880 on the M3 Pro's GPU.
- **The pose:** the site's own DEV hook `pose('veil-side')`, moved to the Cradle as `scripts/nebula-look.mjs` moves it.
- **The capture:** the canvas read within the frame it was drawn in, so no HUD shows. The files here are those frames reduced to 1920×1440.
- **Before and after:** each "off" frame is the same frame with `uShapeReady` set to 0.

| file | view |
| --- | --- |
| `site-pillars-front-off.jpg`, `site-pillars-front-on.jpg` | 1.6 radii out, before and after |
| `site-pillars-side-off.jpg`, `site-pillars-side-on.jpg` | 55° round: the columns move against each other, because they are a volume |
| `site-pillars-near-off.jpg`, `site-pillars-near-on.jpg` | 1.15 radii out, a little above |

**How the brick goes in.** Behind `NEB_SHAPE` (`nebula/houdiniShape.js`, `nursery.js`), the brick fills the cloud's glowing heart (`uShapeTune.w` 1.6).
- **Form:** where the brick has gas or dust, it gives the form, and the march's own noise still grains it.
- **Light:** the brick's lines take the cloud's own palette, by how ionised the gas is. Its dust is lit where its baked skin is, and the cloud's star no longer lights every column.
- **Shadow:** the light march toward the star crosses the brick's dust.
- **Round it:** the cloud's own gas stays as the glow.
- **Debug:** `uShapeTune.z < 0` draws the brick alone, to see where it sits.
- **Erosion:** the brick's thin edges are eroded by the march's own finest noise (a 19.3-cycle tap and its `b` and `c` octaves), cores kept, as games draw clouds (a baked shape, a tiled detail). The rims are broken into filaments with `pow(gas, 1.35)`, and the floor's lit skin is dimmer.
- **Defaults:** `uShapeTune` (32, 4.5, 3.3, 1.6).

**Still short of M16:**
- **Up close the columns are soft.** At 4K the eroded rims read as grain rather than crisp filaments, and a near cloud is drawn into a slot that is a share of the frame (`budget.js`'s `NEBULA` scale). On Ultra, a brick's cloud wants a bigger slot, which is the deep-space lane's budget.
- **The form is a warped-lookup bake with 5 advection steps.** The globule-scale detail and the streaming tails want a real solve (Pyro, with the front eroding the columns), which is the next bake.
- **The rims are warmer than Hubble's Hα pink.** They take the cloud's palette.
- **These frames are from the M3 Pro.** The owner's PICTURE is a 5090 frame at 3840×2160 (#3001, 7785849611); that waits on the bricks being where the desktop can fetch them (R2, or an `-out` branch).
