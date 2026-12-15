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
| the first hero rock: Bennu’s measured shape on the belt’s nearest rocks (2026-12-14, pull request #2507) | `belt-rock-bennu.jpg`, `belt-boulder-bennu.jpg` (High, the 30,000-triangle level, 2K maps) | the same two views as `belt-rock-before.jpg` and `belt-boulder-before.jpg`: a top-shaped rubble pile with a rough limb where a smooth lump was; 1,955,876 triangles in the frame where 1,253,340 were. Not yet right: every near rock is the one Bennu; its relief reads softly, since the map’s second light, ambient and environment still fill its shadows; the painted blotches of the old shader still lie over it |
| the generated rock and two rocks dealt by shape (2026-12-15, pull request #2507) | `belt-rock-dealt.jpg`, `belt-boulder-dealt.jpg` (High, 30,000-triangle level); `belt-rock-low-dealt.jpg`, `belt-boulder-low-dealt.jpg` (Low, 1,200); `baked-frag-a-phase60.jpg`, `baked-frag-a-phase60-other-side.jpg` (the baker’s own picture, generator 2); `rocks-beside-photographs.jpg` | the near rocks are two bodies, Bennu and the generated fragment `frag-a`, dealt across the belt’s four shapes; the blotches are off them: `paint` 0 now takes the shader’s noise pits out of their relief and roughness as well as their colour (at 0.2 the pits’ colour went, but the same noise bent into the normals still drew blotches a quarter of the rock across). Generator 2 gave `frag-a` a rubble skin of 32,000 blocks with smooth seas between, worn small craters and plain body noise, where generator 1 had a clay skin, pumice holes and contour lines. Not yet right: the near views are lit from behind the eye, so the relief reads flat, and the map’s environment fill tints the stone pink and lays a pale sheen on it; two rocks are still few (the library is next); rocks still pass through each other where they are sown |
| the library: four bodies on the belt’s four shapes (2026-12-15) | `library-belt-rock.jpg`, `library-belt-boulder.jpg`, `library-belt.jpg` (High); `library-belt-rock-low.jpg`, `library-belt-boulder-low.jpg`, `library-belt-low.jpg` (Low); `baked-eros-phase60.jpg`, `baked-itokawa-phase60.jpg` (the baker’s own pictures) | the near rocks are `frag-a` (two in five), Eros, Itokawa and Bennu (the boulders), each from its own shape model or the generator, where #2507 dealt two. Eros’s and Itokawa’s files: 6.5 and 7.4 MB for all five levels; a visitor on High fetches 1.3 and 1.5 MB, on Low 0.1 MB each, and the far rung 0.1 MB each. Not yet right: Eros’s model has plates of about 30 m on a body 34 km long, so drawn at a belt rock’s size it is smoother than the rest, a pale potato; a rock’s three scales stretch it further. Its relief wants the generator’s grain and boulders laid over it, a later step |
| rocks that turn (2026-12-15, `beltSpin.js`) | `spin-belt-rock.jpg` (High), `spin-belt-rock-low.jpg` (Low): before on the left, after on the right | the same view, every rock now at its own phase of its turn (a held pose stops the clock at 0): the light, its terminator and the baked relief turn with each rock, so its normals and tangents turn with it. Triangles as before (High 2,002,850 against 2,002,682) |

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

## Beside real photographs

`rocks-beside-photographs.jpg`: above, our Bennu and `frag-a` as the baker draws them (one light at 60° phase, grey on black, albedo raised to be seen); below, photographs. Bennu’s surface: NASA/Goddard/University of Arizona (OSIRIS-REx PolyCam, NASA images, `2019-02-25_regolith_image_compilation`). Ryugu: JAXA, University of Tokyo, Kochi University, Rikkyo University, Nagoya University, Chiba Institute of Technology, Meiji University, University of Aizu, AIST (Hayabusa2 ONC-T, 30 June 2018). Itokawa: ISAS/JAXA (Hayabusa AMICA, release 051110-6.1). Eros: NASA/JHUAPL (NEAR Shoemaker, PIA02923). The photographs are here as references only; nothing on the site draws them.
