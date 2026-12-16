# Under a whole cover the map, the galaxy and the Curve render every fourth beat

**Under a whole cover the map, the galaxy and the Curve render every fourth beat** (2026-12-16, `claude/transitions-tunnel-cost`). The owner: “the animation tunnels are laggy.” [The decision](../../../decisions/2026-12-16-a-world-that-draws-its-own-frames-thins-its-render-under-a-whole-cover.md).

- `lib/screenCover.js`'s `createCoverSkip` (tested): a world whose step is in its draw renders the first beat under a whole cover, then every fourth, then the first after it, and keeps stepping every beat. It is used in `universe/scene.js`, `galaxy/scene.js` and `curve/scene.js`.
- `hyperspace3d/scene.js`: a crossing says the page is hidden whole while its picture fills the screen (`crossCovered`, now and `OPAQUE_LEAD` on).
- `scripts/tunnel-cost.mjs` counts the draw calls a frame on the page's canvas and on the overlay, and names the worst frames. Through the map's jump the page's draws fell from 2,660 to 1,318 ([the numbers](../../evidence/transitions/README.md)). The crossing's stalls come from the galaxy building under it, and are next.
