# A star is lit as a lens sees it: a hot disc, a thin rim, a trace of flare

## Context

The owner, 2026-12-13: “Improve the star’s lighting and effect as sometimes its too much and i want it more realistic like pbr and no mans sky”. [The research](../research/2026-12-13-how-a-star-is-drawn.md) set the home sun against what a camera sees and what games draw. Its limb darkening was the sun’s own law. Four things were more than a lens would show:

- the disc was the map’s deep orange with patches half as bright again as their neighbours, where a 5,800 K photosphere is nearly white and even;
- the corona was drawn brighter than white out to four radii, a brown haze over a third of the frame, where a real corona is a millionth of the disc;
- the flare’s seven sprites were drawn at one size and full strength whatever the star’s size, so from 3.8 radii a six-pointed burst and a streak lay over the disc and the ship, and from the overview the streak crossed the whole frame;
- the exposure stopped down to 0.85 at most, with the sun filling the frame.

Two ways were weighed. To take the corona and the flare out and let the bloom draw all of the glow, as the research’s physics has it: right, but the bloom’s glare has a threshold tuned for every engine and bolt on the map, and a bare disc in software GL read as a planet. Or to keep each part and bring it under what a lens allows.

## Decision

The second. In `universe/sun.js` and its twin `sunNodes.js` the surface goes half-way to a warm black body’s colour with its patches pulled a third toward their mean, a little hotter (`uHeat` 3, was 2.6); the corona is a tight rim (falling over a fourteenth of a radius, was a ninth), its streamers under half what they were, its colour `CORONA_COLOUR` (1.7, 1.25, 0.8; was 2.4, 1.5, 0.75), the chromosphere’s jets six tenths. `lib/three/flare.js`’s parts are a trace (the halo 0.4, the burst 0.26, the streak 0.2 and half a frame’s height across, the ghosts under a tenth), and `pointLike` takes the whole flare down as the disc grows: whole to 0.06 of the frame’s half-height, a quarter from 3.8 radii, a tenth from the home stations. `lib/three/exposure.js` stops down to 0.7.

The flare’s rule is in `lib/three/`, so every scene that draws that flare takes it: the universe map’s two stars and a landing’s sun.

## Consequences

From the overview the sun is a small golden disc with short spikes and no bar across the frame. Close in it is a bright gold face going orange at the limb, with a thin rim, nothing laid over it or the ship, and the sky seen beside it. The layout’s `CORONA.reach` is untouched, so the home stations’ ring (which is set by it) stands where it did. Everything else on the frame is three tenths darker at most while a sun fills it, and comes back at 0.6 a second as you turn away.

Seen in software GL only (`scripts/universe-check.mjs`, high, the pace held at 0): `overview`, `falcon-sun`, `station`, `marvel`, before and after.

## Revisit when

The disc reads as too pale or the rim as too thin on the owner’s machine (`uHeat`, the surface’s mix and `CORONA_COLOUR` are the numbers); the bloom’s glare loses its threshold, when the corona can go altogether; or a generated star gets a flare of its own.
