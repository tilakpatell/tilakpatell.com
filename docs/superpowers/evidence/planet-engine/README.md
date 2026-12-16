# Planet engine evidence

The pictures and numbers of Astra's new planet engine (`src/astra/planet/`; [the design](../../specs/2026-12-16-astra-planet-engine-design.md)), a dated folder a run.

## 2026-12-16-mountains-software

The engine's first mountains, in software GL (WebGL2 fallback), 960 × 540, Ultra. Made by:

```
SIDES=new SIZE=960x540 LEVELS=ultra FRAMES=2 node scripts/planet-engine-proof.mjs mountains
```

on branch `claude/astra-planet-engine-air` (the engine with the air lane's TSL air, #3240, and `scripts/planet-engine/surface.js`, a first TSL port of the ground layers' rules and scans, #3174).

- **The world:** Pelara (`u1:mw:0:2`). The page found its highest ground on the collision ground over 20,000 directions: 8,843 m at 70.02° W, 50.79° N, at noon.
- **The shots** look out over its range, heading 0.6 rad:

| shot | chunks | triangles | darkest 1 % | median | brightest 1 % | spread | fine detail |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `from-10km.webp` | 226 | 525 k | 0.107 | 0.444 | 0.57 | 0.464 | 0.009 |
| `from-2km.webp` | — | — | 0.204 | 0.408 | 0.559 | 0.355 | 0.010 |
| `standing.webp`, 1.7 m on the summit | — | — | 0.135 | 0.470 | 0.578 | 0.444 | 0.013 |

- **The bar** (#3001, 7774508180) asks for darks under 0.06, a spread of at least 0.8, and fine detail of at least 0.05 at 2 to 20 m. None of these frames meets it.

**Seen, and whose:**
- From 2 km, the near ground is scalloped and smeared: the generator's relief at that scale, and the port's normal mapping, untuned.
- Standing:
  - the snow carries dark squiggles: its scans at too large a scale;
  - orange zig-zag patches show where snow slides off steep ground and soil shows instead of rock. The splat's slope is the coarse mesh's interpolated normal, so the triangles show in the weights.
- **Not yet in:** the terrain shadow (#3219), the ground layers' own port with its crest, flow and ground clock, and plants (#3249).
