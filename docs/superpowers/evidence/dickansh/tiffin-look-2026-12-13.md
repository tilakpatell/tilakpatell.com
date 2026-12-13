# Dickansh’s world: the Tiffin House’s surfaces and light

The tiffin-look lane of 2026-12-13: the Tiffin House’s hall, its kitchen and the tawa’s close-up, from flat paint lit from inside to scanned materials lit by the room. Software GL (SwiftShader) in the container, 1280 × 800: counts, bytes and pictures, not frame times.

## How it was measured

```
node scripts/dickansh-cost.mjs --tiers low,mid --places tiffin-hall,tiffin-station --shots <dir> --out <dir>
node scripts/dickansh-cost.mjs --tablet --places tiffin-hall,tiffin-station --shots <dir> --out <dir>
```

`main` at `e05941a9` is `cost-tiffin-surfaces-before.json`; the branch, with `main` at `85047d9b` merged in, is `cost-tiffin-surfaces-after.json`. `scripts/dickansh-frames.mjs` has no Tiffin House places, so how sharp it draws was judged from the pictures. Each picture, before and after, at `low` and `mid`, was looked at; the pictures are not committed.

## What was seen before

- **The hall.** The checked floor was its 3 m scan repeated every 0.6 m, a small picture over and over, with a lamp’s white blob on it; the walls flat mint over a flat white dado, no joint between them; the ceiling a cream plane made to glow; nothing darker under a table or a chair than beside it.
- **On `low`.** None of the scans showed. The house’s kit puts every plain material in a few draws as it is built, and the scans arrive after: a scan laid on a material already flattened was never drawn. The hall on `low` was flat colour throughout.
- **At the tawa.** The worktop a grey sheet with a clipped highlight, the bins’ lamp burning the pans’ rims and the lip white, the tawa a ringed picture, the tools’ board one flat brown, the tray a grey slab, the floor painted stripes, the cupboards flat teal outlined in chocolate.
- **The lights.** The hall’s and the kitchen’s two lamps were shown and hidden by `.visible` as you came within 40 m, and a light shown or hidden has every material in the scene built again; their decay was 1.4 and the bins’ lamp’s 1.2, from before the decision of 2026-12-12.

## What changed

- Each scan lies at its own size (`tiffin/scans.js` `tiledBox`): the hall’s floor in 40 cm squares, its tiles 21 cm, the kitchen’s terracotta 26 cm. Each material’s roughness multiplies its scan’s own, so the granite and the glazed tiles are polished, not the mirrors they were at a quarter of their scans’ roughness.
- Four new CC0 scans from Poly Haven (`scripts/tiffin-assets.mjs`, `public/cc0/README.md`): `paint` for the hall’s mint and the kitchen’s yellow (distemper over plaster, its stains the scan’s, its colour the material’s), `ceiling` for both ceilings, `kfloor` (terracotta) for the kitchen’s floor in place of the painted check, `enamel` (painted sheet steel) for the cupboards, each door its own patch of it.
- The hall’s dado has a border of deep green glazed tile and a granite skirting; the painted kitchen tiles and the backsplash have their grout’s relief and the glaze’s gloss, made from the same drawing (`scans.js` `reliefOf`), and glow no more.
- Contact shades (the kit’s `shade`, one instanced draw) under every table, chair, the counter and the cupboards’ plinths; each table set with a turned steel jug and three tumblers in the kit’s merged draw.
- Indoors, `tiffin/run.js` brings the scene’s environment (a RoomEnvironment) from the party’s 0.18 to 0.75 (`ROOM_LIGHT`), eased with `lib/ease.js`’s `approach`: a uniform, so nothing is built again as you cross the door. The emissive the hall’s surfaces carried to look lit is gone.
- The tawa is seasoned iron: near black, brown seasoning, carbon toward the rim, its middle polished by the oil and the turner (`foodkit.js` `ironTexture`, `ironRough`, 1024). The tools’ board wears the wood scan; the tray is pressed steel with a rolled lip.
- The lights: the hall’s and the kitchen’s lamps are always in the scene and dimmed to nought when far, at decay 2 (41 and 31, the strength they had where they work); the bins’ lamp is 1 at decay 2 (it was 4), the room filling the rest.

## Before and after

| place | draws | triangles | textures | programs |
| --- | --- | --- | --- | --- |
| hall, low | 225 → 238 | 467k → 475k | 213 → 245 | 191 → 170 |
| tawa, low | 76 → 89 | 92k → 101k | 250 → 282 | 207 → 181 |
| hall, mid | 309 → 312 | 1,006k → 1,017k | 312 → 329 | 227 → 194 |
| tawa, mid | 113 → 117 | 163k → 176k | 349 → 366 | 244 → 209 |

The thirteen draws more on `low` are the scanned materials kept their own draws so that they show (the kit’s `live`), where before they were flattened into a few draws of plain colour; on `mid` the scanned materials were already their own draws, and the three are the new border, the kitchen’s gap colour and the shades. The triangles are the jugs and tumblers (24 and 20 sides round), the tray’s lip and the border and skirting. The textures are the four scans and the reliefs. Fewer programs are made at every place (on `mid` 227 → 194 in the hall): the house’s lamps are no longer hidden and shown, so the scene’s materials are built once for one set of lights. Downloaded by the time you stand in the hall: 15.0 → 15.1 MB on `low`, 23.0 → 23.4 MB on `mid`.

On a tablet (744 × 1133, touch, 3D on, `low`), after: the hall 203 draws and 418k triangles, the tawa 68 and 100k; the day starts, the tawa opens and its pictures read as the desktop’s (not measured before).

What a visitor downloads: the four scans are 438 kB at full size (`mid` and up) and 90 kB in their `-sm` copies (`low`); they come with the party’s venue, as the house’s other scans do. Dickansh’s world is behind its password and not in `WORLD_MB`’s list (`src/components/worlds/worlds.js`), so there is no entry to raise.

## The fryer’s oil, and the build

Found by the smooth lane (`scripts/dickansh-smooth.mjs --tiers low --parts steady`, on its branch, pull request #2008, with this one merged in for the measure): the fryer’s oil ripples every frame, and it did so through an array of arrays, a destructuring a vertex for each piece, and three’s `computeVertexNormals`, which reads each corner into new vectors. The pieces’ places now go into one array made with the kadai, the heights are written straight into the positions, and the normals are made again on the arrays as they are (`tiffin/normals.js`, tested against three’s). The tawa’s iron canvases paint each seasoning cloud in its own square, not the whole 1024 canvas seventy times.

| place, low | JS a step, ms | garbage a step | the most of it |
| --- | --- | --- | --- |
| hall | 1.6 → 1.3 | 999 → 564 KB | `computeVertexNormals` 273 KB → the party’s `multiplyMatrices` 107 KB |
| tawa | 1.5 → 1.2 | 883 → 452 KB | `computeVertexNormals` 274 KB → the party’s `multiplyMatrices` 100 KB |

`createTiffin` builds in one task (about 430 ms in software GL, the smooth lane’s measure). It is synchronous and made by `herostage.js` (the smooth lane’s file), so slicing it would change that file’s hand-over; it is left.

## Left

Read only in software GL. See the room on a real chip and a supported tablet, above all the brushed worktops and the granite under the tube lights and the room’s reflections (`run.js` `ROOM_LIGHT`, 0.75), and whether the party seen through the open front is too bright while you’re inside (the environment’s strength is the scene’s, so the court through the doors takes it too). `scripts/dickansh-frames.mjs` has no Tiffin House places, so how sharp the scans draw is not measured. The station’s meter (`stationmeter.js`) is unlit and untoned and still blooms into a bright bar beside the bins; it is the game’s, left as it was. The cooks, the guests and the props loaded by `props.js` have no contact shade of their own. The `paint` scan’s normal map is almost flat for its 118 kB; a 512 copy would do. The kitchen’s hood, its spice shelf and its rail are still the kit’s plain steel and colours.
