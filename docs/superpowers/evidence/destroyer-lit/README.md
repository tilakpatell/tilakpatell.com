# The Star Destroyer you fly, lit as a hull rather than glowing white

Taken 2026-12-15 on `claude/amazing-euler-f6hfua`. `main` is c8e7fc0f5, on the left of each pair; this branch is on the right. Software GL (SwiftShader), 1280 × 800, the pace held at its whole picture.

Each pair is the flown Star Destroyer near home from a held view, aimed from the ship’s place on the map (`state.ship`) and its length (`state.model.length`). The views:

- **sun:** from its star’s side, raised;
- **shadow:** from the far side, the star behind it;
- **close:** low over the deck, the superstructure filling the frame.

The probe was the session’s own and is not kept; `destroyerLook.test.js` holds the materials.

## The live materials, on `main`

Read off the mounted ship on High: the hull (Painted alloy), the service galleries and the drive casings each had an emissive of white at 0.45, their colour map as the emissive map. 12 of the ship’s 14 meshes cast and take shadow; the other two are the exhaust and the stand-in. The scene’s sky is its environment. On this branch the hull, galleries and casings have no emissive. The galleries keep the file’s metalness 0.31 and roughness 0.64, the casings 0.22 and 0.69, and the sky in the hull is 1.

## Ultra

Mean grey of the whole frame, `main` → this branch:

| view | main | branch |
| --- | --- | --- |
| sun | 32.1 | 16.1 |
| shadow | 53.7 | 36.0 |
| close | 93.3 | 39.5 |

The hull no longer shines white at every angle. The face turned from the star is darker than the face towards it, the paint’s panels and seams show, and the superstructure’s steps shade the deck behind them.

![from its star’s side: main, this branch](ultra-sun.jpg)

![from the far side: main, this branch](ultra-shadow.jpg)

![close over the deck: main, this branch](ultra-close.jpg)

The drives’ bells are still white. That is their own glow, the engines’ lane (#2677), and is not changed here.

## Low

Low draws the Star Destroyer’s far mesh up close: one vertex-coloured mesh with no maps (`public/models/imperial/README.md`). The fill needs a paint map, so it never reached this mesh. Mean grey: sun 17.8 → 16.5, shadow 28.2 → 29.8, close 45.5 → 43.5. That is the same picture, within what changes between two runs.

![from its star’s side, on Low: main, this branch](low-sun.jpg)

No page error and no shader error on either side, at either level.
