# One picture: hyperspace

The one-picture lane's hyperspace ([the hand-off](../../HANDOFF-one-picture.md), [what landed](../../landed/one-picture/2026-12-15-hyperspace-joins-the-picture.md)): a ship riding hyperspace's tunnel in the one picture (`src/components/hyperspace3d/ridePicture.js`), before and after.

## How the pictures are made

```sh
node docs/superpowers/evidence/one-picture-hyperspace/tools/ride-shots.mjs before --kinds falcon,cruiser,xwing --quality high,low --at 3400
node docs/superpowers/evidence/one-picture-hyperspace/tools/ride-shots.mjs before --stage --kinds cruiser,falcon --quality high,low
```

`tools/ride.html` (`tools/ride-page.js`) is served by the dev server (`tools/ride-shots.mjs` starts its own) in headless Chromium, in software WebGL, at 1280 × 720.
- **The ship:** the universe map's ship built as the map builds its stand-ins (`universe/shipModels.js`'s `buildShip`; the models themselves are in the bucket, not the repository), handed to the jump through `lib/jumpShip.js`.
- **The ride:** `hyperspace3d/scene.js`'s `run()` takes it through the tunnel with a ride, as the map's hyperspace jump does.
- **The clock:** the page's clock is the script's. `performance.now` and `requestAnimationFrame`'s time are stepped 50 ms a frame to 3,400 ms into the jump, the ship riding the tunnel, and `Math.random` is seeded, so the same reading draws the same frame.
- **The hold:** the tunnel is held as a page loading behind the jump holds it.
- **Before and after:** "before" is shot from `main` at `1d74ed3c`, "after" from the branch merged with it.

`--stage` (`tools/stage.html`, `tools/stage-page.js`) is the other side. In the tunnel the camera rides behind the ship, and in the one picture the light it flies into is ahead, so a ride's frame shows only the side away from the key. The stage takes the copy the ride takes (`shipCopy.js`'s `copyShip`), three-quarters on, on black, and lights it:
- `lit`: from the camera's side, up and to the left;
- `unlit`: from ahead, as the tunnel's heart.

On the branch that is the one picture (`ridePicture.js`: the tunnel the dome, one key). On `main` it is the tunnel's lights as `rideShip.js` had them: its sky (1.6), the key (1.2) from that place, and the rim (2.5) from the other side, no film.

## The pictures

The files are `<kind>-<view>[-low]-<before|after>.jpg`; High has no level in its name.

| view | what it is |
| --- | --- |
| `falcon-3400`, `cruiser-3400`, `xwing-3400` | the ride, from behind, 3,400 ms into the jump |
| `cruiser-stage-lit`, `falcon-stage-lit` | the copy lit from the camera's side |
| `cruiser-stage-unlit`, `falcon-stage-unlit` | the copy lit from ahead |

What they show:
- **The ride.** Before, the ship's back was lit from behind the camera and the sky's grey-white fill was on every side of it. After, its back is in the tunnel's own light: blue from all round, the white of the heart on its edges ahead.
- **The stage, before.** A ship lit and unlit look almost the same: the hemisphere's fill lit the shade as much as the key lit its side.
- **The stage, after.** The lit side has a terminator. The cruiser's toon hull steps from pale to the tunnel's blue at its drawn band (`rampOn`, its own gradient), and the Falcon's panels catch the key. The unlit side is lit by the tunnel round it alone.
- **Low.** It draws the same light with a smaller sky (32 texels a face against High's 128) and the key's shadow at Low's map size; nothing falls back to a Lambert.
