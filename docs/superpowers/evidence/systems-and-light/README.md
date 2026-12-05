# Systems that turn, and light by distance: before and after

The pictures and numbers for `docs/decisions/2026-12-05-worlds-turn-and-light-goes-by-distance.md`. Software GL (SwiftShader), high, 1280 × 720, `scripts/universe-check.mjs --frames 5 --draws`. The before is `main` at 70aeb7cf; the after is this branch. A held pose stops the shared clock at 0, so each world shows the face its spin gives it there. Left is before, right is after.

## A near world and a far one

![Marvel, Travel, an inner world and an outer world, before and after](near-and-far.webp)

Top to bottom: `marvel` (Ember’s nearest, 4,100 out, 1.3 of the old light), `travel` (Halcyon’s farthest, 8,200 out, 0.49), `inner-world` and `outer-world` (the first and the seventh planet of `E:1,0:0`, an M star: 354 and 2,317 out, shares 1.3 and 0.05).

- The inner world was a crescent: its day side was worked out in the map’s axes and read in the world’s, so it faced wherever the ship’s heading left it. It faces its star now.
- The outer world was lit as brightly as the inner one. It is dim, in its star’s colour, and still read against the sky.
- Each hand-made world leans on its own axis and shows the face the shared clock gives it.

The seven planets of that system, by how far out they go round: 354, 732, 866, 1,098, 1,429, 1,833 and 2,317; their shares of the star’s light: 1.30, 0.53, 0.38, 0.23, 0.14, 0.08 and 0.05.

## No star

![a rogue in the Core’s sector, one past the rim, and the Wanderer, before and after](no-star.webp)

Top to bottom: `rogue-core` (`E:0,0:w4655`, 14,000 from the home sun), `rogue-rim` (`E:9,0:w3855`, nine sectors out), `wanderer`. Before, each had a day side and a terminator from the strongest star in reach, however far. After, none has: two faint lights from opposite ways, and the Wanderer its auroras.

## The rest, as they were

![the Home station, Middle-earth, the Caribbean, Games, Rick and Morty’s world and a generated system from its edge, before and after](the-rest.webp)

Top to bottom: `station`, `middleearth`, `caribbean`, `gaming`, `rickmorty`, `expanse-system`. The home system and the glow-lit worlds are lit as they were. The Caribbean is 6,800 from Halcyon now, in 0.70 of the old light. Each planet shows another face and a lean.

## Numbers

Draw calls, triangles and the mean of five frames (ms). Software GL: the times compare only with each other, and move by a tenth and more from run to run.

| pose | calls | triangles | frame |
| --- | --- | --- | --- |
| `overview` | 90 → 103 | 586,921 → 594,921 | 158.1 → 147.7 |
| `station` | 75 → 77 | 568,077 → 572,484 | 378.5 → 375.8 |
| `middleearth` | 38 → 38 | 142,601 → 142,601 | 318.1 → 335.0 |
| `caribbean` | 38 → 38 | 134,661 → 134,661 | 365.2 → 315.8 |
| `gaming` | 42 → 42 | 123,663 → 123,663 | 221.3 → 270.1 |
| `rickmorty` | 41 → 41 | 144,207 → 144,207 | 575.3 → 535.8 |
| `expanse-system` | 38 → 34 | 224,838 → 223,620 | 75.7 → 87.6 |

Where the counts differ, the two `--draws` lists differ only in the traffic passing at that moment (its hulls, its engines’ and exhausts’ instances, its bolts): every other row is the same object with the same calls and triangles. The worst frame is `rickmorty`’s, 575.3 before and 535.8 after.

The new poses (`marvel`, `travel`, `inner-world`, `outer-world`, `rogue-core`, `rogue-rim`, `wanderer`) are not on `main`: their befores were shot from `main` with this branch’s `poses.js` laid over it, while the test suite ran beside it, so the pace had stepped the ship’s detail down and their counts are not this table’s kind. Only their pictures are compared. After, alone: 48, 38, 38, 44, 36, 35 and 44 calls; 130,883, 130,281, 108,161, 98,889, 96,059, 65,587 and 139,374 triangles.

## Made again

```
node scripts/universe-check.mjs --quality high --frames 5 --draws \
  --poses overview,station,middleearth,caribbean,gaming,rickmorty,expanse-system,marvel,travel,inner-world,outer-world,rogue-core,rogue-rim,wanderer
```

## Three suns where three glows were

The second pull request, the same day. Before is `main` at 0583328a.

![Vesper and Chorus; Schism and Middle-earth in Vesper’s light; Rick and Morty’s world before and after](three-suns.webp)

Top: `vesper` and `chorus`. Middle: `schism`, and `middleearth` lit by Vesper. Bottom: `rickmorty` before (the rift’s glow) and after (Schism). The worlds are lit as they were; the light has a source now.

| pose | calls | triangles | frame |
| --- | --- | --- | --- |
| `middleearth` | 38 → 38 | 142,601 → 142,607 | 335.0 → 330.7 |
| `rickmorty` | 41 → 41 | 144,207 → 144,213 | 535.8 → 475.2 |

The frame’s total is six triangles more with three more suns on the map; the two `--draws` lists, object by object, are the same. `vesper`, `chorus` and `schism` draw 22, 40 and 37 calls and 71,674, 72,419 and 72,909 triangles.
