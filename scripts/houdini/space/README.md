# Houdini bakes for space

The bakes Houdini makes for the universe's space. Each one is a family generator plus a seed: the same seed gives the same member on any machine. The design, the budget and the hooks are in `docs/superpowers/specs/2026-12-16-houdini-space-design.md`.

| file | what |
| --- | --- |
| `nebula_bake.py` | Runs in `hython`. Builds the SOP network for a nebula family, cooks it, and writes the slice atlases, `meta.json`, two preview marches and the `.hip`. |
| `nebula_lib.py` | Pure numpy, no Houdini: a seed's layout, the atlas layout (the contract with `src/lib/three/sliceAtlas.js`), the PNG writer, the preview march. |

```
HB=/Applications/Houdini/Houdini22.0.508/Frameworks/Houdini.framework/Versions/Current/Resources/bin
"$HB/hython" scripts/houdini/space/nebula_bake.py --seed 1 --res 256 --out out/
for n in 256 128 64; do cwebp -lossless -z 9 -exact -metadata none out/pillars-1/atlas-$n.png -o out/pillars-1/atlas-$n.webp; done
```

**Before publishing:**

- The outputs go to R2 through `scripts/assets-publish.mjs`, never into git.
- Keep `-exact` and lossless: the atlas is data, not colour.

**Where it runs:**

- On the owner's Mac (`hython` under the Education licence) or the `houdini` runners (`scripts/houdini/README.md`).
- A 256³ cook takes about 5 s on the M3 Pro.
