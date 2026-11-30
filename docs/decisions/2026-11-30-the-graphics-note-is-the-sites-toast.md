# The graphics note is the site’s toast, the same on the map and every world, and its steps are in Settings

**Date:** 2026-11-30 · **Status:** accepted · **Where:** `src/lib/gpuHint.js` (`HINT`, `whereOf`), `src/components/worlds/` (`WorldGate.jsx`, `GpuHint.jsx`, `worlds.js`’s `flownAt`), `src/components/Achievements.jsx` (the toast), `src/components/settings/` (`DeviceReadout.jsx`, `Settings.jsx`, `SettingsHost.jsx`), `src/lib/palette.js` (`openSettings({ at })`)

## Context

The decision of 2026-10-13 (`2026-10-13-the-browser-is-told-how-to-reach-the-card.md`) told a visitor on a processor’s built-in graphics how to reach a graphics card in a panel over the world: 480 px wide and 419 tall at a laptop’s size, a paragraph and three steps, in the middle of the screen, up until it was closed. It came in over the galaxy’s loading screen and stayed over the flight and over a landing. The universe map, flown the same way on the same chip, said nothing. The owner called it clutter and asked for one way of saying it, the same on the universe and the galaxy.

## Decision

It is said as the site says anything else: its one toast (`Achievements.jsx`’s queue), top centre under the nav, a title and one sentence, up ten seconds, with one button, How. How opens Settings at About this device, where the chip, who chooses it and the steps are kept for as long as the chip drawing is a built-in one. The toast is sent once a chip (`tp-gpu-hint`, as before) wherever the visitor flies: a world or the universe map (`flownAt`). So that the map’s toasts and the worlds’ are in one place, the toast is top centre on the universe map too (it was at the foot there, over the flight’s instruments). A toast waits while the launch covers the page, as it waits for a tour.

## Consequences

- Nothing stays over the flight. A visitor who misses the ten seconds finds the steps in Settings (the gear, or ⌘K’s Settings), under the readout that names the chip.
- The toast can carry an icon, one action and its own time (`notify`’s last argument); nothing else uses them yet.
- The Star Wars worlds’ card for a weak chip (`UnfitCard.jsx`) gives the steps as it did.
- Still nothing is detected for certain: the sentence says “if”.

## Revisit when

- The conditions of the 2026-10-13 decision change (Chrome on Windows honours `powerPreference`, or a browser names a second adapter): then the note and the block both go.
