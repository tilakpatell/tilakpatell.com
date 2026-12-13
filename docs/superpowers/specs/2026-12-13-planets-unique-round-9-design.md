# No two generated planets alike: a sea’s waves and whitecaps

Lane P1’s ninth round, planned 2026-12-06 and landed 2026-12-13. It follows [the seventh round’s sea](2026-12-06-planets-unique-round-7-design.md), whose “not in scope” it takes up. It was planned with the coordinator and the flying lane, whose `water.js` it touches with their yes.

## What was wrong

A generated sea on the ground was one flat plane: its own colour, roughness and clarity since round seven, but no surface at all, so a choppy sea and a glassy one differed only in their glint.

## The design

- **One texture for every sea.** `expanse/flight/waveMap.js` makes, once a page and in code (no file), a 256 × 256 RGBA texture:
  - its RGB is a normal map of a swell and a chop, each a sine of a whole number of cycles across the tile, so it wraps with no seam;
  - its alpha is the crests;
  - it is seeded, so it is the same every visit.

  It is repeating and mipmapped, with anisotropy 4 for a grazing view: 256 KB, about 341 KB with its mipmaps. It lives for the page: a sea’s dispose leaves it be.
- **The sea wears it** (`expanse/flight/water.js`), on a generated sea or lake with a `chop` only (`generated.js` now carries round seven’s chop onto the spec’s water):
  - **Waves:** `normalScale` is 0.08 + 0.9 × chop, so glassy is nearly flat and choppy is rough.
  - **Tiling:** one tile is 40 m, so the sheet’s 1 km snap is 25 whole tiles and its jump never shows.
  - **Drift:** the tile drifts by the scene’s time alone, wrapped (`place(ship, at, t)`; `module.js` hands it its clock).
  - **Whitecaps:** past a chop of 0.5, whitecaps on the crests (`onBeforeCompile`). A second reading of the crests, larger and turned, moves the threshold, so they gather in clumps rather than the tile’s rows, and they fade out from 1.5 to 4 km. The chop is a uniform and the program key a constant (`flight-water-foam`), so every foaming sea shares one program.
- **What doesn’t change:**
  - **Low tier and touch screens:** no waves. On an emulated tablet a choppy sea’s worst frame rose more than the 5 % the plan allowed.
  - **The fifty and the sites:** no `chop`, so exactly today’s material.
  - **The ocean from space:** untouched.
  - **Draws and geometry:** no new draw, mesh or geometry.

## Not in scope

Foam along a sea’s shore. The plane doesn’t know the depth under it, so it would need the ground’s height read in the water’s shader.
