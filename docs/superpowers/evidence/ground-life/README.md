# What stands on a generated planet’s ground: the numbers

The lane’s measurements, a section a pull request. Everything here was drawn by Chromium’s software GL (SwiftShader) in a container with no graphics chip: the counts are what the scene hands the renderer, and no frame time here is a real chip’s. Frame times on a real chip are owed on every tier.

## The woodland (2026-12-14)

`node scripts/flight-ground-life-shot.mjs --out <dir> --label <before|after> --quality <high|low>` against a dev server, on Selimo (`e:1,0:0:1`, a forest), Taedixa (`e:1,0:0:4`, bare rock) and Vaemalo (`e:1,0:0:6`, a desert): the ship held 38 m up and 190 m short of the nearest tree (or rock), then the pilot on foot 26 m from it. The pictures are remade by the script and not kept here.

Files a forest fetches, by tier (a form’s model about 110 KB, 73 to 168 KB; a bark scan’s colour, normal and `arm`):

| tier | the bark’s colour and normal | the leaf cutouts |
| --- | --- | --- |
| High, Ultra | 4096: 9.0 MB, as before | 0.14 to 0.35 MB each, 1024 |
| Mid | 2048: 3.8 MB | the same |
| Low | 1024: 1.0 MB | the same |

Before this, High and Ultra fetched the same bark and two models; Mid fetched the kit’s trees and Low nothing.

What the scene hands the renderer on Selimo, one pose (the ship 38 m up and 190 m short of the tree at 101, 69; then the pilot 26 m from it), 1280 × 720, software GL. “Trees” is the instances at each level: full branches, simpler branches, shaded crowns.

| view | kinds of tree | trees: full / simpler / crowns | meshes | triangles |
| --- | --- | --- | --- | --- |
| High, flight, before | 2 | 5 / 54 / 345 | 226 | 3,248,134 |
| High, flight, after | 12 | 8 / 79 / 303 | 258 | 3,276,622 |
| High, on foot, before | 2 | 4 / 49 / 406 | 252 | 3,293,377 |
| High, on foot, after | 12 | 7 / 86 / 352 | 284 | 3,332,383 |
| Low, flight, before | 0 (code-built cones) | 0 / 0 / 0 | 208 | 1,206,406 |
| Low, flight, after | 12 | 0 / 6 / 240 | 227 | 1,226,264 |
| Low, on foot, before | 0 | 0 / 0 / 0 | 234 | 1,223,898 |
| Low, on foot, after | 12 | 0 / 4 / 272 | 251 | 1,245,686 |

The pictures, a pair a view: `woodland-flight-before.jpg` and `-after.jpg`, `woodland-foot-…`, and the same on Low as `woodland-flight-low-…` and `woodland-foot-low-…`. Twelve kinds of tree cost 32 more draws on High and under 1% more triangles; Low gains its trees for 19 draws and 20,000 triangles.

Against Astra (`woodland.js:7-42`, `grove.js:575-649`, `canopy.js:9-14`), what this closes and what it does not:

| row | Astra | the site before | the site after |
| --- | --- | --- | --- |
| tree forms a world | 18, picked a tree by climate | 2, picked a world | 18, picked a tree by the same rule |
| levels that draw them | every quality | High and Ultra desktops | every level, touch too |
| bark | one 4096 colour and normal pair | the same | the same (2048 on Mid, 1024 on Low) |
| trees a km² | to about 28,900, a 5.55 m lattice | to about 977, 32 m cells | unchanged: the next pull request |
| a tree’s size | life | about four times life, one size a world | about four times life, each form in proportion: life size comes with the lattice |
| far stands | cards on a 10.8 m lattice to 1,030, 1,880 and 5,120 m | crowns to 2.6 km (High), 3 km (Ultra) | crowns to 3.7 and 4.2 km, where the rows end; Astra’s cards are the next pull request |

Not measured: any frame time on a real graphics chip. Not shot: Taedixa and Vaemalo, which grow no trees and are unchanged by this; Vaemalo’s flight does not start on `main` in software GL. No side-by-side with Astra’s own page yet: a site planet is not an Astra world, so the reference will be Astra’s own forest at a like sun angle.
