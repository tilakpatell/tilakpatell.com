# Floors and heights: who stands on what

The numbers behind the entry of the same name in `docs/superpowers/landed/galaxy.md` (2026-12-06, `claude/sw-engine-floors`).

## The names

Every `level.json` under `public/models/galaxy/bf2017/levels/` (29 packs and districts) was read for meshes the game places and never draws, and for ceilings.

| name | packs that place it | what it is | before | now |
| --- | --- | --- | --- | --- |
| `square_shadow_01` | bespin 5, endor 4, endor/bunker 14, endor/station 5, geonosis 1, geonosis/second 8, kashyyyk 24, kashyyyk/second 33, kessel 4, naboo 3, naboo/hangar 3, naboo/market 7, tatooine 2, kamino/venator 5 | a 10 m square of two triangles that only casts a shadow | drawn, and a floor at its height | `PROXY`: dropped on every tier |
| `square_invisible_castshadow_castradiosity` | kessel 3 | the same | the same | `PROXY` |
| `forestbase_treeshadow_01` | endor/village 4 | a tree’s shadow caster, 18 m wide and 0.7 m thick | the same | `PROXY` |
| `arcticbase_shadowplane_01`, `kes_enlightenshadowblocker_01`, `…enlightenproxy…` | none (the builder leaves them out) | lighting stand-ins | not placed | `PROXY`, should a pack place one |
| `…ceiling…` (not `floorceiling`) | 194 mesh names placed 4,399 times over bespin, endor, geonosis, hoth, kamino, kashyyyk, kessel, naboo, scarif, tatooine, yavin and a space map; 1,979 of those placings thin and 2 m wide by their bounds | ceilings and their lights | a floor where thin and 2 m wide, or 4 m wide with a hull | a box, never a floor (`lid`) |

Left as they were: `fakeshadow_01` (bespin/m2bes 15, paint), the `…occlusion…` domes on Kamino (under a metre), `towerhugesection07_gameplaycollision` (Bespin, drawn on ultra only), `csg_planeblack_01`.
