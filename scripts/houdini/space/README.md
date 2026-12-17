# Houdini bakes for space

The bakes Houdini makes for the universe's space. Each one is a family generator plus a seed: the same seed gives the same member on any machine. The design, the budget and the hooks are in `docs/superpowers/specs/2026-12-16-houdini-space-design.md`.

| file | what |
| --- | --- |
| `nebula_bake.py` | Runs in `hython`. Builds the SOP network for a nebula family (`--family pillars` or `walls`), cooks it, and writes the slice atlases, `meta.json`, two preview marches and the `.hip`. |
| `viewer/` | `serve.py --data <bake dir>` serves a 3D viewer of the baked members at Low, High and Ultra. It uses three.js from `node_modules` and the site's own loader. |
| `nebula_lib.py` | Pure numpy, no Houdini: a seed's layout, the atlas layout (the contract with `src/lib/three/sliceAtlas.js`), the PNG writer, the preview march. |

```
HB=/Applications/Houdini/Houdini22.0.508/Frameworks/Houdini.framework/Versions/Current/Resources/bin
"$HB/hython" scripts/houdini/space/nebula_bake.py --family pillars --seed 1 --res 256 --out out/
for n in 256 128 64; do cwebp -lossless -z 9 -exact -metadata none out/pillars-1/atlas-$n.png -o out/pillars-1/atlas-$n.webp; done
python3 scripts/houdini/space/viewer/serve.py --data out/   # then open http://127.0.0.1:8731/
```

**Before publishing:**

- The outputs go to R2 through `scripts/assets-publish.mjs`, never into git.
- Keep `-exact` and lossless: the atlas is data, not colour.

**Where it runs:**

- On the owner's Mac (`hython` under the Education licence) or the `houdini` runners (`scripts/houdini/README.md`).
- A 256³ cook takes 11 to 34 s on the M3 Pro with advection.

## Solved families: walls, globules, shells (`families/`)

Three more families, each a solve rather than a drawn form, with a baker of their own that reuses the pillars' pieces (`nebula_lib`'s atlas and preview, `nebula_pyro`'s optical depth and flow). A seed picks a member; `?houdini=<family>-<seed>` shows it in the site.

| file | what |
| --- | --- |
| `families/layouts.py` | Pure numpy: what a seed gives each family (where the cloud is denser, where the light or the blast comes from) and the member's `tune` for the site. |
| `families/vex.py` | The families' VEX and settings (`DEFAULTS`). |
| `families/bake.py` | Runs in `hython`: builds `/obj/family_<family>`, solves it, writes the atlases, `meta.json` (with `tune`), two offline previews and the `.hip`. |
| `families/check.py` | Plain Python: layouts repeat for a seed, differ across seeds, stay in the box, and their VEX formats. |

- **walls** (Carina's Cosmic Cliffs, Webb's weic2205a): a slab whose crest and face a cluster above eats in Pyro; dense cores stay as peaks, thin pockets go as bays, and its foot thins into the cloud below.
- **globules** (IC 2944, Thackeray's globules): small dense cores in a thin cloud the light clears; what each core shades is left as its tail, and the cleared gas glows round them.
- **shells** (the Veil, heic1520a): a blast's arrival time through uneven gas, the shock slower where the gas is denser (Kompaneets), relaxed so it wraps round cloudlets (Huygens). The shell is the level set at the time its mean radius is the layout's, a thin cooling layer behind the front; blue holds how fresh the shock is ([O III] at the front), not starlight.

```
H="C:/Program Files/Side Effects Software/Houdini 22.0.508/bin/hython.exe"
"$H" scripts/houdini/space/families/bake.py --family walls --seed 1 --res 256 --out C:/houdini-space/walls/bake   # --cpu: no OpenCL
node scripts/houdini/space/webp.mjs C:/houdini-space/walls/bake/walls-1
python scripts/houdini/space/families/check.py
```

Pyro on the processor runs dense (`--cpu`): the smoke object is not sparse, so the solver may not be either.
