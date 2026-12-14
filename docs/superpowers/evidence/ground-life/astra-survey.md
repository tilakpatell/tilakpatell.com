# Which of Astra’s generated worlds grow anything, seen standing on them (2026-12-14)

The question: if a generated planet is drawn as Astra draws it, is it a wood or a bare ball? Asked because the owner’s test for the route is “Whatever looks visually best”, and Astra’s plant cover comes from each place’s climate.

How it was shot: Astra’s own bundled page, `/astra/explorer/index.html`, served by the site’s dev server and driven through `window.astra` in Chromium’s software GL (no graphics chip): `astra.nav.reset(astra.lookup('<address>'), { a, b, h })` with `h` 0.0018 km, the clock stopped, graphics `Eco`, 1280 × 720, the page’s panels hidden. A place’s biome and cover are read from `astra.state.last` (`climate.biome`, `forest`). Ready came at 86 s, the terrain at 115 s, a settled ground frame by about 270 s. The driving method is the orbit lane’s (`scripts/orbit-planet-astra-side.mjs`).

## What the code says (Astra at a9405ee)

Cover is `render.js:212` `v.forest = cover(v)`, then `render.js:246-252` and `ecology.js:13-19`: rainforest, temperate and taiga take the climate’s wood; ocean, freshwater, airless, ice and gas give none; desert 0.053 or none; every other land biome 0.053 to 0.067. Only the wet class has such a climate (`climate.js:41`, `terrain.js:328-330`). The grove is made where cover passes 0.043 below 2.8 km (`render.js:252`).

## What the pictures say

In Astra’s first 40 systems, 15 addresses are wet worlds; the rest are rock, desert, lava, ice or gas.

| world (address) | class | place | cover | picture |
| --- | --- | --- | --- | --- |
| Earth, Hoh Valley (Astra’s Places 53) | wet, mapped | temperate forest | 1.00 | `astra-hoh-valley.jpg` |
| Delelinyn (`u1:mw:11:4`), a 0.834, b 0.599 | wet, generated | temperate forest | 0.98 | `astra-delelinyn-temperate.jpg` |
| Asiavan (`u1:mw:2:2`), a 3.317, b −0.690 | wet, generated | taiga | 0.59 | `astra-asiavan-taiga.jpg` |
| Asiavan (`u1:mw:2:2`), a 2.6, b 0.1 | wet, generated | alpine | 0.065 | `astra-asiavan-alpine.jpg` |
| Oserinum (`u1:mw:6:3`) | wet, generated | desert, then mineral in 44 places tried | 0.053 to 0.066 | not kept |
| Ravyles (`u1:mw:13:2`) | wet, generated | mineral | 0.059 | not kept |
| Ossa (`u1:mw:0:1`) | desert | desert | 0 | `astra-ossa-desert.jpg` |
| Vey (`u1:mw:0:0`) | lava | volcanic | 0 | `astra-vey-volcanic.jpg` |
| Kora (`u1:mw:0:6`), Isorus (`u1:mw:1:5`) | ice | ice crust | 0 | `astra-kora-ice.jpg` |
| Talyra (`u1:mw:8:0`) | airless rock | airless | 0 | not kept |

- A generated wet world’s forest is the same wood as Earth’s in Astra: trunks a few metres apart with flared roots, grass and herb clumps over the floor, ferns, flowers, stones, fallen logs and stumps, and the trees’ shadows on the ground.
- A wet world is not forest everywhere. The first land found on four of them, eight places tried each, was alpine, desert, savanna or mineral ground with a few herbs and stones. A forest had to be looked for: found on two of the three worlds searched over 44 places.
- Every other class is bare by design.

Beside the site’s own forest world at the same height (Selimo, `woodland-foot-after.jpg` once #2469 lands): a few trees fifty metres off on a flat green ground with a handful of flowers. Astra’s planting is far ahead, and the difference is how many trees and how much ground cover stand near the eye, not the tree models, which are the same eighteen.

Not done: four more wet worlds were still being shot when this was written; no picture is level with the horizon by intent (the camera takes Astra’s default heading); nothing was timed on a real graphics chip, and `Eco` is Astra’s lightest setting, so these are its floor, not its best.
