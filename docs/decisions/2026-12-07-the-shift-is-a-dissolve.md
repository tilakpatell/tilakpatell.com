# The HUD's shift to a new skin is a dissolve, not a cut

## Context

The owner, 2026-12-07, after [the universe wears a character](2026-12-07-the-universe-wears-a-character.md): “Make the transition to the new region theme gui is smooth not abeupt.”

The shift from that decision was a 640 ms glitch:

- The parts' slices were cut by `clip-path` and held in steps.
- Their colours were split, with a flash at the brightest step.
- A rain of code covered the screen at 0.82 opacity.
- A timer put the new skin on at 42 %.

Measured on the real app in software GL, entering a region holds the main thread for a few hundred milliseconds while the world loads. In one case the timer's swap came at 1,002 ms, after the CSS glitch had ended and the HUD was coming back. The new skin was put on in plain sight. When both timers came late together, a second, needless shift followed.

## Decision

**A dissolve in two halves, each waiting for the one before** (`universe/HudShift.jsx`; the timing, the filters and the parts in `hudSkin.js`'s `SHIFT` and `PARTS`, tested):

- **Down.** The HUD's parts ease down to a glimmer (`filter: opacity(0.06) blur(3px) brightness(1.5)`, 560 ms, ease-in) and are held there. These are the component's own animations (`element.animate`), not a CSS cut.
- **The swap.** The new skin goes on only when those animations have ended, on their own clock, not a timer's.
- **Up.** Once React has put the new skin on `<html>`, before the frame is painted, the parts come back from faint (760 ms, ease-out). The new skin's colours, fills and lines ease in over half a second (`skins.css`).
- **The rain.** It falls softer: half as bright, faded at the top and bottom, in as the HUD goes down and out as it comes back.
- **A skin asked for mid-shift waits** (`shiftFor`). Before the swap, the swap takes the newest; after it, another shift follows once this one is done.
- **With reduced motion there is no shift.** The site's rule already cuts every animation short, so the new skin goes straight on.

## Consequences

- No step shows the swap. A busy page holds the HUD faint a little longer rather than swapping it lit, and only one shift runs at a time.
- A shift is 1.3 s, not 0.64 s, and its parts are found when it starts. A part that mounts mid-shift comes up as it is.
- While a shift runs, the parts' own colour transitions give way to its half-second ease, and their own filters to its fade.

## Revisit when

- The shift feels slow when crossing regions often.
- A part of the HUD that wears the skin is added: it joins `PARTS`, and `skins.css`'s colour ease follows (a test holds the two to the same list).
