# Broken ships

The pieces a ship breaks into, made ahead in Houdini from its own model. They replace the six generic `public/models/gen3d/break-*` wreck shapes for the ships that have them. Each piece is the part that broke, cut along the ship's parts row: its root, its seam and its box (`src/lib/combat/shipParts.js`). The ship's paint stays on the outside. Inside is what tore: the torn edge of the plating, the inner skin, frames and stringers, ducts and cables. The ship's own model is only read and never changed.

How they are made: [`scripts/houdini/ships/README.md`](../../scripts/houdini/ships/README.md).

## The files

`public/models/broken/<kind><cut>.glb` comes in four cuts: `.ultra`, `.hq`, the plain one (Mid) and `.lo`, held to `scripts/gen3d/budget.mjs`.

**Triangle counts.** A cut is counted as the most it draws at once: every part, plus the two halves the body breaks into when the ship splits.

**No maps in the files.** Each piece's materials are slots named for the ship's own materials (extras `shipMaterial`). A loader fills them from the ship it has already loaded, with the vertex colour multiplied in for scorch. The inside's slot is `interior` (extras `trim`). It takes the shared trim sheet.

**The shared trim sheet.** `public/models/broken/trim/interior.{color,normal,orm}.webp` at 2,048, and `.lo.webp` at 1,024 for Low. Colour is lossy, and normal and ORM (occlusion, roughness, metalness) are lossless, per [the WebP rule](../health/RULES.md). Strips across the top tile along u: torn edge, flange, web, duct, cable, burnt edge, quilted blanket. Two squares sit below them: inner plating and insulation. Every broken ship uses the same sheet.

**How a file is laid out.** Nodes are named as [colliders from names](colliders.md) asks:

| node | what it is |
| --- | --- |
| `<kind>_broken` | the root. Its extras `fracture` give the unit frame (`unit.mid`, `unit.length`), `metres`, `kg`, the cut and every piece. |
| `piece_<id>` | one piece, its origin at its collider's middle in the file's frame. Its extras give the part, the parts it carries, its kind, share, mass (kg), root, seam and collider (unit frame). |
| `part_<id>` | its outside. |
| `part_<id>_torn` | its inside: what the tear shows. |
| `part_<id>_physical_dynamic` | its body: extras `mass` in kg, with one `cuboid` child scaled to the part's box in file units. The ball is `part_body_physical_fixed`, because it is the ship's own body. |
| `piece_body-fore`, `piece_body-aft` | the halves a split death makes (`breakup.js`'s `halves`), cut at the body's middle along z. The whole ball (`piece_body`) is drawn as the two halves' meshes together, so the file holds them once. |

**Units.** The file is in the ship model's own units, as the ship is. A loader scales a broken ship by the same factor as the ship: `metres / unit.length` metres per file unit.

**Mass.** Each piece's mass is `kg × max(0.02, share)`, read off the parts row exactly as `breakup.js` reads it. The ship's mass comes from `scripts/houdini/ships/fracture_extract.mjs`'s `SHIPS`, and its source is in the extras (`kgFrom`). On Low a fused piece carries its parts' summed mass, and its box holds all their boxes.

**Low.** Low has fewer, bigger pieces of the same break, never a sprite. Each wing goes with its pylon, and the parts too small to read at Low's distance ride on the ball.

## The ships

| ship | from | pieces | Ultra | High | Mid | Low |
| --- | --- | --- | --- | --- | --- | --- |
| TIE fighter (`tie`) | `public/models/imperial/tie-fighter.glb` (current 4-mesh Battlefront-2017-sourced TIE, 57,264 triangles: `Geo`, `Geo_2`, `Geo_3`, `Geo_4`) | hatch, two engines, two pylons, two wings, ball, two halves; Low: two wings with their pylons, hatch, ball | 99,977 triangles, 1.82 MB | 91,330 triangles, 1.69 MB | 58,897 triangles, 1.24 MB | 17,998 triangles, 0.39 MB |

**Credit.** A broken ship's credit is its ship's. It gets its own line in `src/data/modelCredits.json` when the fight first loads it: that file's test asks that every credited file is used by the site.

**Not drawn yet.** Nothing on the site loads these files yet. Drawing them in the fight is a change to `src/lib/three/fx/wreckage.js`, agreed between the lanes that own the fight's fire and its wrecks.
