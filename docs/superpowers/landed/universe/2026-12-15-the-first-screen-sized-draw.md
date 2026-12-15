# Wait for the first screen-sized draw

2026-12-15, `codex/smooth-reveal`. The map and galaxy now leave the veil in
place until the graphics chip finishes the first full draw. A fresh mount
reports the final percentage on that signal. It stops submitting more
frames while it waits. Leaving during a download, leaving during the wait and a failed handover are
covered in `src/runtime/runtime.test.js`.

A 9 Mbit/s line takes at least 69 s for the 14 station textures on High.
The map gives the first view priority, renews the 45 s stall timer on
progress and uses the same full-resolution textures for the gate. The
Striker and Defender go last. Their exact geometry bounds are measured
2,048 vertices per turn and their materials prepared separately. See
[the decision](../../../decisions/2026-12-15-the-map-loads-the-first-view-before-its-reserve.md).

On the first instrumented desktop run, the two new shader programs and
the screen-sized target allocations moved behind the veil. The worst
interval fell from 25.97 s to 21.91 s on software GL. It still spanned
the full steady window. [Measurements and charts](../../evidence/smooth-reveal/README.md)
cover the desktop, tablet, galaxy and phone. [What remains](../../left/universe/verify-the-first-fifteen-seconds.md)
includes hardware pacing and the remaining over-budget frames.
