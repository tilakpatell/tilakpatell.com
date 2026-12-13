# No two generated planets alike, round 6: a giant’s isles, cloud

Lane P1’s sixth round, 2026-12-06, after the coordinator’s note that a giant’s floating isles read as flat, untextured triangles, and with the flying lane’s yes on its files. Every picture is headless software GL’s (SwiftShader), and every count here is exact.

## The picture

[isles-mid.jpg](isles-mid.jpg): before (left) and after (right), at mid, by `OUT=… QUALITY=mid node scripts/flight-sky-shot.mjs e:2,3:10:5 e:2,3:0:4 e:2,3:0:2 --views north`. The before is `main`’s `expanse/flight/wonderScene.js` in place.

- **Kreru** (`e:2,3:10:5`, methane blue) and **Bubrind** (`e:2,3:0:4`, sulphur ochre), two giants’ decks. Before, the isles were point-down cones in the deck’s darkest band. After, they are heaps of cloud in the deck’s pale band: Kreru’s pale blue, Bubrind’s cream.
- **Vizta** (`e:2,3:0:2`), a rock world. Its isles are as they were: stone cones under a grassy top.

## What changed

Only `wonderScene.js` changed. Its `SHAPES.isle` takes `soft`:

- **On a giant:** one part, `cloud`. It is a broad flat puff (`IcosahedronGeometry(0.5, 1)`) with a smaller one on its shoulder (both `lumpy()` since the house style: see “The house style” below). Their normals are kept round rather than faceted, and their vertex colours are greyer toward the belly. The material is a `MeshStandardMaterial` with `vertexColors`, lit a little from within, so its shade side isn’t a hole in the sky.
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

## The house style

On 2026-12-06 #1731, the site’s house style ([the decision](../../../../decisions/2026-12-06-the-house-style.md)), landed after this round and crossed it in `wonderScene.js` three ways. Two of them turned `main` red, and the third undid the cloud.

1. **The pin.** The house style re-made the rocky isle on purpose, creased and rounded, so the test’s pin of it no longer matched. The pin’s job is that a giant’s cloud leaves a rocky isle alone. It is renewed to #1731’s isle (714 and 144 vertices, `d7eccf4f` and `711f79f5`), the same hashes #1731’s own head `5683949` draws.
2. **The heap’s small puff** was an icosahedron of no detail, which the house style’s `faceted` ratchet (held at 0) counts. Both puffs are now the house style’s lump, `grain.js`’s `lumpy()`, at one step of detail: 80 triangles each, so 160 a heap, one draw.
3. **The models.** The house style puts Meshy’s isle model in place of the isle’s shape once it loads (mid tier and up). On a giant that model, which is rock, took the cloud’s place again. A giant’s isles now keep their cloud and never ask for the model.

[house-style-mid.jpg](house-style-mid.jpg): `main` after #1731 (left) and with this fix (right), shot as above.

| | draw calls / triangles, `main` → fixed |
| --- | --- |
| Kreru’s frame | 79 / 1,456,313 → 79 / 484,153 |
| Bubrind’s frame | 75 / 1,883,317 → 78 / 486,869 |
| Vizta’s frame (rock) | 93 / 2,177,527 → 93 / 2,177,527 |

On a giant, the isle model’s triangles (about a million a frame) go with it. `wonderScene.test.js` gains one test: a giant’s isles stay cloud when the models load. It fails on `main` and passes with the fix.

## Follow-up: a heap shaded, not a plate

After the coordinator’s review, a heap read flat up close: Bubrind’s near one, lower left, was a pale plate with almost no shading. [heaps-shaded-mid.jpg](heaps-shaded-mid.jpg) shows Kreru and Bubrind as `main` draws them since the house style (left) and shaded (right), shot as above.

- **Shape.** The broad lump stands taller (0.55 of its width, from 0.42) and lumpier (`lumpy()`’s amount 0.2, from 0.14). A third puff was tried in the first heaps; on `lumpy()`’s uneven outline it isn’t needed, and it would cost 80 triangles a heap.
- **Shading.** Each corner runs from half-bright at the belly to whole on top (it was 0.72 to whole). It is a little lighter or darker by a hash of its place, the same for every face that shares it. The glow from within is 0.18, down from 0.28, so the light’s own shading shows.

| frame at mid | draw calls / triangles, before → after |
| --- | --- |
| Kreru | 79 / 484,153 → 79 / 484,153 |
| Bubrind | 78 / 486,869 → 78 / 486,869 |

The geometry is the same 160 triangles a heap in one draw; only its shape and its colours move.
