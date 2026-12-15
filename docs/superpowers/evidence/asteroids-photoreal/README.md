# Asteroids, before

The owner, 2026-12-14: “Asterioids also have no detail and PBR and effect and model needs improvement. Also how they generate”. These are the map’s rocks as they stand on `main` that day, before any of that work, with a reading of what each is made of. Drawn in software (SwiftShader), 1280 × 720.

| picture | what it shows |
| --- | --- |
| `belt-overview-before.jpg`, `belt-overview-low-before.jpg` | the home belt from the map’s overview, High and Low (`universe-check.mjs --level 0 --poses overview`), before pull request #2467 |
| `belt-inside-before.jpg`, `belt-inside-low-before.jpg` | the `belt` pose, High and Low: Low’s rocks are smooth lit balls, with none of the pits and cracks |
| `belt-rock-before.jpg`, `belt-rock-low-before.jpg` | one belt rock (the third largest plain one, 6.9 across) a third of the frame, lit from the sun’s side, High and Low: on High a smooth lump with blotches and hairline cracks painted on; on Low a bare smooth ball |
| `belt-boulder-before.jpg`, `belt-boulder-low-before.jpg` | a boulder (one rock in forty, 12.4 across) the same way: its eight craters are too shallow to read |
| `debris-rock-before.jpg`, `debris-rock-low-before.jpg` | a rock of the deep-space debris stream: an 80-triangle shape whose facets show on High and whose silhouette is a few straight edges |

The three close pairs are on full sharpness with the HUD hidden, the belt held still (it turns while a software frame draws) and the eye put by one chosen rock. They are remade, the same camera every time, by `node scripts/universe-check.mjs --quality high --level 0 --poses belt-rock,belt-boulder,debris-rock` (`scripts/lib/rock-views.mjs`).

Not shot yet: a loose rock by the ship (a meteor storm) and a generated field.

## No rock through another

`sown-belt-boulder.jpg`, `sown-belt.jpg` (High), `sown-belt-boulder-low.jpg`, `sown-belt-low.jpg` (Low): each before on the left, after on the right: 305 pairs of the home belt’s 2,140 rocks overlapped, by as much as 79 %: in the boulder view a dark rock sat inside the boulder. Each pair is pushed apart, half each, until their clearances (1.4 × the largest scale) meet; the boulder now stands clear. Triangles in the frame as before (High boulder view 1,287,226 against 1,287,126)

## After, step by step

| step | pictures | what changed |
| --- | --- | --- |
| the airless light, no fill, the measured colours (2026-12-14) | `belt-rock-after.jpg`, `belt-inside-after.jpg`, `belt-overview-after.jpg` (High); `belt-rock-low-after.jpg`, `belt-inside-low-after.jpg`, `belt-overview-low-after.jpg` (Low: the same light and colours, on its plain surface) | the rocks are stony grey and carbon-dark where they were orange-brown; their shapes and surfaces are not yet touched. Worse: the belt is darker from the overview, and without #2467’s small bodies (not on this branch’s `main` yet) it is thin |

## What each rock is today

Every rock is an icosphere pushed about by sines, with no texture map. The exceptions are the Meshy props, at 600 to 2,999 triangles and maps of 1,024 pixels or less.

| rock | where | shapes | triangles | material | how many, and how |
| --- | --- | --- | --- | --- | --- |
| home belt | `belt.js`, `lib/three/rock.js` | 3 and a cratered boulder | 80 far, 720 for the nearest 24 (16 on Low); the boulder 180 far | standard, roughness 0.92, no metal; on Mid and High a shader’s pits, cracks, grit and bump; on Low none | 2,140 (803 on a small screen); size (0.15 + u⁴ × 1.9) × 3; no spin of their own |
| rim ice | the same | the same | the same | the same stone, tinted blue | 700 |
| a storm’s rock and ice | `meteors.js` | 1 | 320, or Meshy’s `asteroid.glb` and `ice.glb` at 2,500 on Mid and up (maps 1,024, 512, 512) | the swap drops the shader | 24 rocks, 36 ice; each tumbles |
| a debris stream | `deepspace.js` | 1 | 80 | the shader’s pits | 94; each tumbles in the vertex shader |
| a generated field | `things/shapes.js` | 1 a kind | 320, or `asteroidlo.glb` at 600 on Mid and up (maps 512, 256) | the shader’s layers and rifts | 48, 96, 160 or 240 by level |
| a lone rock | `expanse/scene/nearThings.js` | 1 | 1,280 | the same | 96 a kind at most |
| a generated system’s belt | `expanse/scene/belt.js` | 1 | 80 | the shader’s pits | 90 to 360; not met by the ship |
| a world’s debris ring | `planets.js` | 1 | 180 | standard, no shader | 110 |

Effects: a rock the ship breaks is scaled to nothing for a minute under a flash, a fireball, smoke, sparks and tumbling hull plates; no rock comes off it. Mining gives sparks, a 180-triangle chip, a drifting piece (`ore.glb`, 2,999 triangles) and a glint; a field’s rocks never break up.
