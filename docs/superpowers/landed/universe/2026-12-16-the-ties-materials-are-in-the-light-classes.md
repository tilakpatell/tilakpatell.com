# The TIEs' materials are in the light classes

2026-12-16, branch `claude/tie-material-classes`, pull request #3135. Asked by the ship light lead (session_01HdSkfCprUpgqjEw1q2Fedq) and audited by it before landing.

The TIE fighter, the TIE Advanced and the TIE Striker (`public/models/imperial/tie-{fighter,advanced,striker}.glb` and their `.lo` cuts) are brought to the light lead's material classes: metal 0 or 1, paint 0.35 to 0.75 rough, bare metal 0.15 to 0.45, glass 0 to 0.05. Meshes and UVs are unchanged, and so are the colour maps, except the Striker's wing map.

- `solar`, the wings (34% of the fighter's area): metallic factor 1 → 0. A solar panel is cells under glass, a dielectric. Its roughness and occlusion still come from its map. Before, metal averaged 0.26, with 49% of its texels between 0.1 and 0.9: a half mirror of black space.
- `trim` (47% of the fighter): base colour 0, 0, 0 → black paint at 0.04 linear, so light shows its shape.
- The Striker: `console` → metal 0 and `viewport` → glass (metal 0, roughness 0.05; it was metal 0.47, roughness 0.12). `ion`, the engine pods, → metal 1. They are bare metal at their 0.42 roughness, which is inside the metal class; the lead's name rule would read a pod as paint, and both are inside the model. The `solar` colour map was multiplied by 2.25 in sRGB, from a mean of 0.01 linear to about 0.04: black paint, not a hole.
- `hull` and `lamps`: metal channel snapped to 0 or 1 at 0.5. Roughness and occlusion are kept.

`node scripts/light/audit.mjs` after the change:

| file | material | share of area | metal | grey texels | base |
| --- | --- | --- | --- | --- | --- |
| tie-fighter | trim | 47% | 0.00 | 0% | 0.04 |
| tie-fighter | solar | 34% | 0.00 | 0% | 0.36, 0.40, 0.47 |
| tie-fighter | hull | 10% | 0.04 | 5% (map edges) | 0.42, 0.48, 0.55 |
| tie-fighter | lamps | 8% | 0.11 | 8% (map edges) | 0.38, 0.43, 0.50 |
| tie-advanced | solar, hull | 60%, 40% | 0.00 | 0% | 0.20 to 0.24 |
| tie-striker | hull | 75% | 0.00 | 0% | 0.19, 0.24, 0.30 |
| tie-striker | solar | 25% | 0.00 | 0% | 0.03, 0.04, 0.06 |

The light bench's TIE case changed its subject (a near-black mirror became lit paint), so its rows were measured anew, the TIE's rows alone ([the decision](../../../decisions/2026-12-16-a-bench-case-whose-file-changes-is-measured-anew.md)).
