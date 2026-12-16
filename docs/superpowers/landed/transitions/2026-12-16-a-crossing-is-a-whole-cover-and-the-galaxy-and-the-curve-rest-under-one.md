# A crossing is a whole cover, and the galaxy and the Curve rest under one

**A crossing is a whole cover, and the galaxy and the Curve rest under one** (2026-12-16, `claude/transitions-tunnel-cost`). The owner: “the animation tunnels are laggy.” [The decision](../../../decisions/2026-12-16-a-crossing-that-fills-the-screen-is-a-whole-cover.md).

- `hyperspace3d/scene.js`: a crossing says the page is hidden whole while its picture fills the screen (`crossCovered`, now and `OPAQUE_LEAD` on).
- `galaxy/scene.js`, `curve/scene.js`: `render(ms, now, unseen)`, the runtime's `unseen` read as the map reads it (main's `dcadd752e`), their picture left out of the beats nobody sees.
- `scripts/tunnel-cost.mjs` counts the draw calls a frame on the page's canvas and on the overlay, and names the worst frames. Before main's change, the map rendered under every frame of the jump's dark: 2,660 page draws through one jump. This branch's own counter took that to 1,318 before main landed the same for the map ([the numbers](../../evidence/transitions/README.md)). The crossing's stalls are the galaxy being built under it, and are next.
