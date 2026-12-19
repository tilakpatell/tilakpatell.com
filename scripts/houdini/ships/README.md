# Ships broken into their own pieces

A ship's break made ahead in Houdini: each piece is the part that broke, cut from the ship's own model along its parts row's roots and seams (`src/lib/combat/shipPartsFighters.js`, read through `src/lib/combat/shipParts.js`). Each piece keeps the ship's paint outside and shows what tore inside: a torn rim, the inner skin, frames, stringers, ducts and cables, drawn from one trim sheet every broken ship shares. The ship's own model is only read, never changed. The pieces are an addition, written beside it under `public/models/broken/`; [`docs/assets/broken-ships.md`](../../../docs/assets/broken-ships.md) says what the files hold.

The first ship is the TIE fighter, the hunter the universe map's fight sends most (`src/components/universe/sides.js:58`).

## The steps

Each step takes a place in the machine's queue (`C:\houdini-space\QUEUE.md`): below-normal priority, four threads.

1. **The ship's meshes and its table.** `npx vite-node scripts/houdini/ships/fracture_extract.mjs -- tie` reads the ship's GLB and writes one OBJ a mesh, baked into the file's frame, with `ship.json` (the frame between the file and the parts table's unit frame, the mass, and each part's root, seam, share and collider) to `scripts/houdini/ships/.work/tie/` (git-ignored).
2. **The trim sheet.** `blender -b --factory-startup -t 4 --python scripts/houdini/ships/fracture_trim.py [-- 2048]` paints the shared interior sheet from height fields: torn metal, flange, web, duct, cable, burnt edge and quilted insulation strips, and plating and insulation squares. It writes colour, normal and ORM maps (`.work/trim/`).
3. **The break.** `hython scripts/houdini/ships/fracture_tie.py [ultra hq mid lo]` cuts the ship with Houdini's Boolean (shatter) at each step of the ship's plan (`fracture_tie.py`'s `STEPS`: the wing roots, the pylon roots, the pylon sockets, the hatch, the engines and the body's seam). Each cutter is a box or a ball with a ragged, noisy face, so a tear is never a straight line. `fracture_core.py` then builds each piece's inside along its tear: the torn rim, the inner skin shredded near the rim, ray-cast frames and stringers, and runs of ducts and cables that hang out of the break. It writes `.work/tie/cuts/<cut>.{json,bin}`.
4. **The files.** `npx vite-node scripts/houdini/ships/fracture_pack.mjs -- tie [cuts]` writes `public/models/broken/tie{.ultra,.hq,,.lo}.glb` and the shared trim, `public/models/broken/trim/interior.{color,normal,orm}[.lo].webp`. Each cut is checked against `scripts/gen3d/budget.mjs`.
5. **The look.** `node scripts/houdini/ships/fracture_frames.mjs --kind tie --cut <cut> --sheet` draws the break frame by frame at 3840 by 2160 in the machine's Chromium (`fracture_view.html`). The ship comes first, whole, then its pieces as `src/lib/combat/flight/breakup.js`'s `pieceOf` and `recoil` throw them, with a contact sheet at the end.

`fracture_lib.mjs` is the pure part: the frames, the table as `breakup.js` reads it, the cuts and which pieces each keeps, Low's fusion and the node names. `fracture.test.mjs` holds the lib and every written file to the parts table and the body limits.

## Low

Low gets fewer, bigger pieces of the same break, never a sprite. Each wing goes with its pylon, and the engines stay on the ball. One fused piece carries its parts' summed mass, and its box holds all their boxes (`fuseEntry`). Low skips the small cuts (wing root, engines, the body's seam) and reduces harder. It is about 19,000 triangles against Low's 20,000.
