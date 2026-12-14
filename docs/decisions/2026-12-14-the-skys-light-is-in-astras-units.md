# The sky’s light is in Astra’s units, exactly

## Context

The owner, on the Ultra pairs of [a star is Astra’s point](2026-12-14-stars-are-astras-points.md): “The sky still does not look like astra. Figure it out in depth”, and the same day: “make everything on astra level … EXACTLY FOR BASELINE unless its better”. Read against Astra at a9405ee, the site still differed in what a star’s number means. Astra adds a star’s amplitude into its sky target and takes the whole target through `0.48 x^2.2 + 0.009 x`; the site wrote the catalogue’s `min(2.1, flux)` straight into linear light, so a faint star (amplitude 0.03, Astra’s light 0.0006) was fifty times too bright against a bright one and the sky read as an even snow. The site also kept a least core of its own (0.75 of a pixel, dimmed by coverage), used Astra’s gain of 0.66 for the draw floor alone, added its own black after the decode, gave High 192 neighbours a cell and Mid and Low none, and read a smaller survey plate at coarser angles than Astra’s 8192.

## Decision

Astra’s numbers, as written there. `lib/three/starLook.js`’s `STAR_PROFILE` is Astra’s two Gaussians with a sprite of `max(1, …)` and no least core; every star draw (the catalogue, the navigable systems, the far places and specks) passes its amplitude through `ASTRA_SKY_LIGHT`, as the neighbours, the deep field and the galaxies’ stars already did. The catalogue’s amplitude is `min(2.1, flux) × Astra’s star intensity (1.55, `STAR_POWER`) × 0.66 × the survey’s gain`, drawn to 0.021; the neighbours’ energy takes the same 1.55 (found a day’s work later, against Astra’s own build: the first cut left it out and drew every such star at 0.38 of its light). The band lays Astra’s black (0.005, 0.007, 0.011) under its light before the decode. The neighbours are 384 a cell on every tier. The survey’s LODs are biased by `log2(8192 / plate width)`, so a 4096 or 2048 plate reads the angular scales Astra reads.

## Consequences

- Supersedes the least core of the first decision: a star under a pixel falls on the pixels as it may, as Astra’s does, and its light across a pixel is no longer held steady.
- The navigable systems’ stars and the far places are much fainter than they were: their brightness numbers were written as linear light and are now Astra’s amplitudes. Finding a place is the interface’s work.
- The film curve and bloom after the sky are the universe-picture lane’s; a catalogue point takes whatever the post gives every pixel. Astra gives its points neither.
- Mid and Low draw 48,000 neighbour points more than they did; one draw.

## Revisit when

A side-by-side with Astra’s own build at the same direction still differs: the measurement says where. A real chip shows the neighbours costing Low its frame.
