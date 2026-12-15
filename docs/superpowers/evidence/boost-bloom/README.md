# The boost and the bloom: the pictures

[`sheet.jpg`](sheet.jpg), one sheet, grouped top to bottom (never side by side). **1, the reference** is the cruise before the boost, the picture a boost leaves from. **2, old** is `main` at `7336cab5`. **3, new** is `claude/flight-boost-bloom`, shown at three moments: as the burn lights, held, and let go. It is the universe map in an X-wing, High, in headless Chromium on software GL at 1280 × 720, all from the same dev server with the change stashed and then put back:

```
PORT=5189 node scripts/boost-shots.mjs xwing <out> high
```

Measured, old then new. As the burn lights, the lens is 43.77° and 43.94° and the surge 0.945 in both. Held, the lens is 45.59° and 45.91°. In each frame the old bloom throws the sun's light back over the frame as a hard white ring, and the new one gives a soft, wide tail around a disc that keeps its colour. The figures are in [the entry](../../landed/universe-flight/2026-12-15-the-boost-and-the-bloom-retuned-for-a-photographed-flight.md). Software GL draws at a few frames a second, so the boost-shots script's let-go frame times out with the boost still easing off in both runs, and the eased ramp shows only in `speedFeel.test.js`.
