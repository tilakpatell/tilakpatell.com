# One picture: hyperspace

The one-picture lane's hyperspace ([the hand-off](../../HANDOFF-one-picture.md), [what landed](../../landed/one-picture/2026-12-15-hyperspace-joins-the-picture.md)): a ship riding hyperspace's tunnel in the one picture (`src/components/hyperspace3d/ridePicture.js`), before and after.

## How the pictures are made

```sh
node docs/superpowers/evidence/one-picture-hyperspace/tools/ride-shots.mjs before --kinds falcon,cruiser,xwing --quality high,low --at 2400,3400
node docs/superpowers/evidence/one-picture-hyperspace/tools/ride-shots.mjs before --kinds cruiser,falcon --quality high,low --at 3400 --turn
```

`tools/ride.html` (`tools/ride-page.js`) is served by the dev server (`tools/ride-shots.mjs` starts its own) in headless Chromium, in software WebGL, at 1280 × 720.
- **The ship:** the universe map's ship built as the map builds its stand-ins (`universe/shipModels.js`'s `buildShip`; the models themselves are in the bucket, not the repository), handed to the jump through `lib/jumpShip.js`.
- **The ride:** `hyperspace3d/scene.js`'s `run()` takes it through the tunnel with a ride, as the map's hyperspace jump does.
- **The clock:** the page's clock is the script's. `performance.now` and `requestAnimationFrame`'s time are stepped 50 ms a frame to each moment of the jump (2,400 ms as the ship comes in, 3,400 riding), and `Math.random` is seeded, so the same reading draws the same frame.
- **The hold:** the tunnel is held as a page loading behind the jump holds it.
- **Before and after:** "before" is shot from `main` at `0c239e1f`, "after" from the branch.
