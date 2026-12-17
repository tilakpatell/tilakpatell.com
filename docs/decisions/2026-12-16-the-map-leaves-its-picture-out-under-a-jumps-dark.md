# The universe map leaves its picture out under a jump’s total dark

## Context

The owner, 2026-12-16: “Reduce hyperspace lag”. [A covered world draws at a slower beat](2026-12-13-a-covered-world-draws-at-a-slower-beat.md) thins only a world that steps apart from its draw (its condition 4); the universe map’s draw is its simulation too (`fromScene`), so under its own jump’s tunnel, where the overlay’s canvas is opaque and not a pixel of the map shows, the whole map was still drawn at every beat, post chain and all, beside the tunnel. The map can already step without its picture: under the menu’s still it does (`universe/underStill.js`).

Measured in headless Chromium on software GL (the chip’s work is the processor’s there, so a count and a ratio, not a frame rate), `scripts/perf-probe.mjs`’s jump with the Sun on its line: the map pictured on 14 of 14 beats under the tunnel’s total dark, about 1,200 ms a beat.

## Decision

The runtime tells a world with no `step` which beats under a whole cover nobody sees (`unseen` on the frame: three in four, on the same count and with the same exceptions as a stepped world’s draws going by: a first frame, a frame a snapshot or a copy is taken of, the first beat under the cover and the first after it). The universe map steps on every beat as before and leaves its picture out of the unseen ones. A scene that takes no notice is drawn every beat, as it was.

## Consequences

The same run after: the map pictured on 2 of 5 beats under the dark, and the beats without it about 200 ms, a sixth of what they were; the tunnel’s clock, which waits where it is through a stalled frame, ran through its dark in 5 beats where it took 14. The sky at the far end is made in the map’s step, not its draw, so it is made as fast or faster. The picture the tunnel opens onto is fresh: the jump says its dark off 100 ms before it opens, and the next beat is pictured whatever the count. Not measured on a real chip yet, where the gain is whatever share of the frame the map’s picture was.

The galaxy’s jumps between systems and the Curve are as they were: their scenes do work after their picture that reads it (the galaxy’s live sky), and are not split ([what is left](../superpowers/left/galaxy/the-galaxy-is-still-drawn-under-its-jumps-tunnel.md)). A crew’s door (Rick’s portal, the Blue Sky) says no whole cover, so nothing changes under those.

## Revisit when

A capture on a real chip shows a stale or blank map as the tunnel opens; the map is split into a step and a draw (then the runtime’s own count thins it and `unseen` goes); or something the map does in its picture turns out to keep time by it.
