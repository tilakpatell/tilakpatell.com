# The first Death Star's dish seated in his socket

**The first Death Star's dish seated in his socket** (2026-12-16, `claude/deathstar-dish`). The owner: "Death Star looks bad for the dish maybe make parts of it separately". His dish is a shallow cone of 1,126 triangles with its detail painted on it. On Ultra and High, the part made for it (#2897, `public/models/gen3d/station-dish.ultra.glb` and `.hq.glb`: concentric steps and one centred eye) now takes its place (`src/components/galaxy/deathStarDish.js`, tested). His bowl is hidden and his mount ring kept.

How it is seated:
- The part was made turned 20.0° as his dish is (20.4°). Its axis is turned onto his and it is scaled from its radius of 0.953 to 2.5 (his bowl is 2.475, his ring 2.506, so no gap shows between them). Its front rim sits on the ring's plane.
- The part's middle is its box's: its vertices bunch to one side, and seating it by their mean left a crescent of the hull's hole showing.
- It came out much darker than his hull (its colour map's mean 0.014 in linear light against his hull's 0.214), all metal, and its colour map is a mottle that reads as camouflage once brightened. It is drawn in his hull's mean grey with its map left off, painted metal as his hull is (metalness 0.15). Its relief is its own geometry and its normal and metal-rough maps.

Cost:
- Ultra: 120,000 triangles and one draw more.
- High: 48,000 triangles and one draw more.
- Both also download the file's 1.9 MB, its 4K colour map included though it is not drawn.
- Mid and Low: nothing; his file as it is.

Pictures: `node scripts/deathstar-look-shots.mjs --views dish,whole`.
