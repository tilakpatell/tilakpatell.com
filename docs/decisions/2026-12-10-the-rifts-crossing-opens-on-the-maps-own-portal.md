# The Curve Rift’s crossing opens inside the map’s own portal: the camera dives into it, and the map waits for it

## Context

The owner, 2026-12-10, after [the gate’s beam and gravity](2026-12-10-the-gate-pulls-with-its-beam-then-its-gravity.md): “I don’t like how the Rick portal shows another portal circle when the ship is flying in”. Then, of the fix that opened the overlay’s mouth right on the map’s portal: “Why even need a overlay portal for Rick and Morty jsut use the map one”.

Filmed in software GL, flying into the Curve Rift, the map’s shot had the Rift filling two thirds of the view as the ship went into its eye. Then:

- **The mouth.** The jump’s overlay took the crossing up with a portal of its own at a size measured once (`crossing.js`’s `MOUTH.rift`), smaller than the map’s by then, so a second portal opened inside the first. Opened right on the map’s portal instead, it was still a second portal: its goo the overlay’s own, softer than the map’s, coming up over it.
- **The far side.** The map takes the ship through at the overlay’s flash (`crossNow`), or on its own after `CROSS.most`, 2.5 s of the wall clock. On the film the overlay, fetched and compiled as it starts, was not up in time: the map went through first, and the overlay’s portal swelled over open space.
- **The shot.** Flown into the Rift’s drawn goo before its pull had it through, the crossing started from the map’s own portal’s take; the shot was never told, swung back to the chase view, and the map’s portal slid out from under the overlay.

## Decision

- **The camera dives into the map’s portal.** As the ship goes into the Rift’s goo, however it got there, the map’s camera rushes in after it from wherever it was (`universe/portalShot.js`’s `DIVE`, `diveStop`, `diveEye`, `portalShotScene.js`’s `dove`): along the line to the portal’s middle, turning to look at it, in by the log of its distance over 0.55 s, to where the portal’s lip (`sectorPortals.js`’s `lip`) is 1.3 times the screen’s corner out. The map’s own goo is then all there is to see.
- **The map tells the page only then** (`scene.js`’s `cross`), 3 s at most if its frames are slow, and hands over its portal as it shows (`sectorPortals.js`’s `onScreen`, taken up by `crossing.js`’s `frameOf`), now past the corners.
- **The overlay draws no portal of its own over it.** Handed a mouth already past the corners, it lets the map’s goo show through its own (`crossing.js`’s `seeAt`, the shader’s `uSee`) till its goo gulps open from the eye onto the flume (`T.jump`), and is all its own 140 ms on (`SEE`), before its flash, where the map changes under it; `crossCovered` waits for that.
- **The map waits on the overlay’s flash.** Once the page’s overlay has taken the jump, the page says so (`crossHold`), and the map waits `CROSS.held` (12 s) instead of `CROSS.most`, counted from its telling.

## Consequences

- Going in, you see the map’s portal fill the view and the gulp open in it onto the flume; the overlay’s goo is seen only round the gulp as it rushes out, for a fifth of a second.
- The portal gun’s jump, and a crossing under reduced motion, tell the page at once, as before; there is no dive.
- An overlay that hangs keeps the ship in the goo for 12 s at most, then the map takes it through, and with the overlay’s goo still see-through the far side shows: as before, an overlay that slow plays over the far side.
- On a device under 4 frames a second the dive is cut short at 3 s and the overlay opens over a portal not yet past the corners, as it did before the dive. Seen only in software GL (about 1.5 frames a second here), where the 3 s was raised to film it whole.
- `MOUTH.rift` and `RIFT_OVAL` are used only where no frame is handed over: a crossing played from its start.

## Revisit when

- The map draws its portals another way (not turned to the camera, or its lip at another radius), or the overlay draws the Rift’s goo as the map does.
- The overlay is loaded and warmed before the Rift grabs the ship, so the wait is never needed.
