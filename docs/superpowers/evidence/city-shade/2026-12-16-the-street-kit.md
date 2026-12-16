# Cities on Astra: the street kit, before and after, 16 Dec 2026

The Cities on Astra lane’s answer to the owner, 14:15 on 16 Dec 2026: “The buildings need to be high res models and photo realistic find actual good assets”. The street kit (#3194) stands sixteen real buildings on the lots round the visitor in place of the walk’s boxes. They come from Sketchfab under CC BY and are credited in `CREDITS.md`. `src/astra/city/kit.js` places them; `src/astra/city/heroes.js` draws them in the city’s own light.

Every frame was drawn by `scripts/city-shot.mjs` in this container’s software GL (SwiftShader) at 1280 x 720, one ray a pixel, with the kit’s maps decoded at most 2048 pixels a side (`--kit-tex 2048`; the files keep their own 2K to 8K). They are not GPU frames. The ground is a flat plane with the shot’s own air, not yet Astra’s.

## Mid district from 110 m

Pose: `--kind mid --alt 110 --back 1500 --pitch -0.2 --yaw 0.6 --hour 16`.

- `2026-12-16-kit-mid-before.jpg`: the walk’s boxes with their drawn facades.
- `2026-12-16-kit-mid-after.jpg`: the same with `--kit --kit-reach 1200`. 1,197 buildings of eight models stand on 2,582 lots within 1.2 km. Past that, the boxes remain.

## Core from 200 m

Pose: `--kind core --alt 200 --back 900 --pitch -0.16 --yaw 0.6 --hour 16`.

- `2026-12-16-kit-core-before.jpg`: the walk’s boxes.
- `2026-12-16-kit-core-after.jpg`: 1,054 buildings of fifteen models on 2,457 lots. The towers stand in place of the tall lots and the mid-rises in place of the low ones (`HEIGHT`), so the core keeps its skyline.

## Old district, from an eye 1.7 m over the ground

Pose: `--kind old --street --alt 1.7 --pitch 0.05 --hour 15.5`.

- `2026-12-16-kit-old-street-before.jpg`: the walk’s boxes.
- `2026-12-16-kit-old-street-after.jpg`: the scanned old-town block (right), the apartment houses, brick mid-rises and walk-ups round an open square.

## Time

The kit’s three passes (the G-buffer, the glass, the view from the sun) took 15 to 22 s in software GL for 1,000 to 1,200 buildings. The march took under 0.1 s more.

## What is still wrong, plainly

- **The ground** (streets, pavements, squares) is still the march’s plain grey up close, the most visible fault at eye height. Scanned CC0 materials are next.
- **Past 1.2 km** the buildings are still the walk’s boxes, and a tall core lot no kit tower fits keeps its box.
- **Repetition.** With sixteen models, the same building recurs within a few blocks. The white office slab’s blank back shows when it faces the street, so it is chosen rarely (`weight`).
- **Not on the site yet.** The kit is drawn only by the shot; inside Astra it needs the host to rasterise its G-buffer before Astra’s pass. Low and Mid have no lighter maps yet.
