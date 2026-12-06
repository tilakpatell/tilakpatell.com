# No two generated planets alike, round 6: a giant’s isles, cloud

Lane P1’s sixth round, 2026-12-06, after the coordinator’s note that a giant’s floating isles read as flat, untextured triangles, and with the flying lane’s yes on its files. Every picture is headless software GL’s (SwiftShader), and every count here is exact.

## The picture

[isles-mid.jpg](isles-mid.jpg): before (left) and after (right), at mid, by `OUT=… QUALITY=mid node scripts/flight-sky-shot.mjs e:2,3:10:5 e:2,3:0:4 e:2,3:0:2 --views north`. The before is `main`’s `expanse/flight/wonderScene.js` in place.

- **Kreru** (`e:2,3:10:5`, methane blue) and **Bubrind** (`e:2,3:0:4`, sulphur ochre), two giants’ decks. Before, the isles were point-down cones in the deck’s darkest band. After, they are heaps of cloud in the deck’s pale band: Kreru’s pale blue, Bubrind’s cream.
- **Vizta** (`e:2,3:0:2`), a rock world. Its isles are as they were: stone cones under a grassy top.

## What changed

Only `wonderScene.js` changed. Its `SHAPES.isle` takes `soft`:

- **On a giant:** one part, `cloud`. It is a broad flat puff (`IcosahedronGeometry(0.5, 1)`) with a smaller one on its shoulder (`IcosahedronGeometry(0.3, 0)`). Their normals are kept round rather than faceted, and their vertex colours are greyer toward the belly. The material is a `MeshStandardMaterial` with `vertexColors`, lit a little from within, so its shade side isn’t a hole in the sky.
- **Flown through:** `hit` passes over a giant’s isles.
- **Named:** `spotted` names one “A cloud heap”.
- **Unchanged:** `wonders.js` (where they stand, their sizes, lift and solids) and a rocky world’s isle.

## The frame

| | draw calls / triangles, before → after |
| --- | --- |
| an isle, its geometry | 2 / 102 (body 74, top 28) → 1 / 100 |
| Kreru’s frame | 80 / 348,449 → 79 / 348,201 |
| Bubrind’s frame | 79 / 347,975 → 78 / 347,617 |
| Vizta’s frame | 93 / 787,025 → 93 / 787,025 |

## The guards

- `wonderScene.test.js`:
  - a giant’s isle is one instanced mesh, `wonder-isle-cloud`, of 100 smooth, vertex-coloured triangles;
  - it is flown through and named a cloud;
  - a rocky world’s isle keeps its body and top, their vertices and position hash pinned to `main`’s (`ROCKY_ISLE`).
- `wonders.test.js` is unchanged and green.
- Vizta’s two frames are not compared byte for byte: the flight animates between shots. Its counts match, and its geometry is pinned.

## Not checked

- A real graphics chip.
- Flying into a heap by hand, beyond `hit`.
