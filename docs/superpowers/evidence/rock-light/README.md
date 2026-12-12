# Rocks’ far sides, before and after

The owner, 2026-12-12: “the textures of the rocks and stuff are sometimes just dark black.” What was found and chosen is [the decision](../../../decisions/2026-12-12-stone-is-lit-in-its-shade-by-what-is-round-it.md); this is what it measured.

## How

`node scripts/rock-light-shots.mjs --quality <low|mid|high> --out <dir>`, run on `main` at `7706f4dc` (a worktree) and on `claude/universe-rock-pbr`, 2026-12-12, headless Chromium in software GL at 1280 × 720. It puts the ship off a big rock of each field, the key’s star (`lighting.js`’s `lightAt`) behind the rock (`away`), behind the ship (`lit`) or across (`edge`), and reads the rock’s mean colour on the screen (a box half its size round its middle, sRGB) and the frame’s draw calls and triangles. `rows.json` holds every row.

## The cause, measured in the page (mid)

- A rock’s unlit side is drawn by the house look’s shade (`lib/three/house.js`), its albedo times `uLookShadow`, which on the map is (0.056, 0.055, 0.153) linear. Taking the environment away (the rocks’ `envMapIntensity` 0) or the light probe (`__universeDebug.light.parts({ probe: false })`) moved the far side by less than the belt’s turning between shots: (38, 34, 45) and (43, 38, 50) against (38, 34, 45).
- The belt’s stone has a mean albedo of (0.226, 0.182, 0.139); Meshy’s `asteroid` and `asteroidlo`, which stand in for the fields’, the meteors’ and the Invincible ring’s rocks from mid up, have maps whose mean is (0.055, 0.049, 0.044). Their metalness map is 0 throughout (its blue channel), so metal was not the cause.

## What it measured

The home belt’s far side, seen against the sun (`belt-away`), and its lit side (`belt-lit`), sRGB luma of the rock, with the fill capped (`FILL.cap` 0.35):

| tier | away, before | away, after | lit, before | lit, after |
| --- | --- | --- | --- | --- |
| low | 35 | 57 | 85 | 87 |
| mid | 35 | 64 | 78 | 83 |
| high | 30 | 52 | 79 | 80 |

`before-after-<tier>.jpg`: the six views on `main` (top two rows) and on the branch (bottom two): `belt-away`, `belt-lit`, `belt-edge`; `rim-away`, `debris-away`, `invincible-ring-away`. The belt’s far side goes from a navy silhouette to grey stone with its pits. Its lit side rises a little (1 to 5): its own creases and pits are partly in shade, and the fill reaches them too. Before the cap, the first shots of this branch had the far side at 65, 65 and 57 and the lit side 6 to 12 up; the cap holds the shade under 0.35 of the house look’s full light by luma, so the house look’s soft edge dips by at most 1.75 % ([the decision](../../../decisions/2026-12-12-stone-is-lit-in-its-shade-by-what-is-round-it.md)). The rim’s lone rock is lit by the map’s cool fill out there and was lilac before too; the deep stream’s debris read as dark rock before and after (luma 39 to 49 either way). At mid and high the ring’s view put the camera in Invincible’s air or against a rock, so those rows are not a measure; `ring-after-mid.jpg` is the ring at mid on the branch, before the cap, from its far side and its lit side, shot by hand in the same page with the Meshy rock in.

Meshy’s asteroid’s map, read from the GLBs: its brightest texel is 0.328 linear (`asteroidlo` 0.314), so three times it stays under one (`meshyProps.test.js` holds it).

Draw calls and triangles are unchanged by the change (no geometry or draw added; the fill is a uniform on programs already made): the rows differ only by what traffic was in view, e.g. `belt-away` at high 78 calls and 227,348 triangles before, 76 and 226,656 after.

## Not measured

A real chip and a supported tablet: software GL only.
