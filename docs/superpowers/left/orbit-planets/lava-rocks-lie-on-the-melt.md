# Keep the ground program's rocks off the melt

At eye level on Vey, the ground program's scattered rocks are drawn lying on the surface of active lava channels and pools (frames of `scripts/astra-lava-shots.mjs`, `top` and `close`, 2026-12-15). A rock on a moving channel would ride on it or sink; on a crust a few minutes old there are none. Mask the scatter wherever `lavaAt(o, n).inside` (`src/astra/lavaflow.js`) is true, or where the shader's `lfStream` is above zero. The ground-and-cover lane has been told; this file stands until one of the two lanes lands it.
