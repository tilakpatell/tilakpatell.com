# The full-resolution X-wing and Jedi starfighter

**The full-resolution X-wing and Jedi starfighter** (2026-12-14; branch `claude/fullres-xwing-eta2`; [the asset](../../../assets/hero-ships.md), [the decision](../../../decisions/2026-12-14-the-hero-ships-on-every-tier.md), [the evidence](../../evidence/hero-ships/README.md)): charles.woods’s High Poly X-Wing Fighter (1,005,247 triangles, 47 parts) and Petri Liuhto’s Jedi Star Fighter (369,032) are the galaxy’s `xwing`, `xwing65` and `eta2` on every tier, and the X-wing is the ship you fly. `scripts/hero-ships.mjs` cuts them:
- the X-wing at 620,145 triangles in 27 draws, with its cockpit and physical values by material name; its light cut at 153,860, with Prune and the cockpit’s insides out;
- the Eta-2 whole, its tangents and maps as they came; its light cut at 39,996.
Each row’s `mid` is its light cut: past 6 lengths on a desktop, and as the model on a laptop through `lighterCuts.js`. The X-wing’s far copy (3,999 triangles) is baked from its light cut (`galaxy-lod.mjs`’s `FROM_LIGHT`). The engines are measured on the hull (`engines.js`’s `xwing` and `MOUNTED_ENGINES.xwing`). The flown X-wing is `AS_MADE` in `shipModelsCore.js`, and an `asMade` row is left as made by `tune`. `xwing65.glb`, the Meshy `eta2.glb` and their credits are retired. The first arrival measures 3.21 MB at Low, 7.35 at Mid and 21.10 on a desktop, held under 4, 8 and 25 (from 2, 6 and 15). Close up, per ship (software GL):

| | before | after |
| --- | --- | --- |
| X-wing, High | 5 draws, 33,998 triangles | 27 draws, 620,145 triangles |
| X-wing, Low | 4 draws, 6,918 | 11 draws, 153,860 |
| Eta-2, High | 1 draw, 15,322 | 2 draws, 369,032 |
| Eta-2, Low | 1 draw, 15,322 | 2 draws, 39,996 |
