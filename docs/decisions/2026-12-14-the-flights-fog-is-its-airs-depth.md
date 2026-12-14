# The planet flight’s fog is the depth of its air

## Context

The owner’s ask for the Universe (2026-12-14, [photoreal](2026-12-14-the-universe-is-photoreal.md)) lists “layered distance fog and a long draw distance with no pop-in” and a sky whose haze is the planet’s own. [The survey of that day](../research/2026-12-14-a-planets-surface-against-the-photoreal-list.md) found the flight’s far ground fogged by three’s linear fog: nothing out to `near`, then a straight ramp to `far`, the same at every height and in every colour, toward a two-colour gradient. From 2.5 km up the ground was one flat sheet; low down the sky kept a bright band along the horizon under full cloud, because the dome draws no deck within a few degrees of it.

Astra, the look to reach, marches every ground ray through a curved shell of air and scatters along it (`applyAir` in the vendored viewer). The flight draws meshes through three’s materials straight to the canvas, with the tone map inside each material, so a march a pixel has no pass to run in.

## Decision

The flight’s fog is the optical depth of the planet’s own air along the ray, in closed form (`src/components/expanse/flight/aerial.js`, drawn by `src/lib/three/house.js` under `look.air`). The gas and the haze each thin with height on their own scale height, so the depth of a path is the density at the eye times `(1 − e^(−k)) / k` for the `k` scale heights it climbs; what comes through is `e^(−depth)` a colour, the gas taking blue first; the sky’s colour that way stands in for the rest. The numbers are the planet’s (`lib/space/astra.js`’s column a colour, scale height and haze, the same the dome reads). A world with no such numbers takes a grey haze from the distance its fog closed at; an airless one none.

Weather and events keep their one handle, three’s `fog.far`: a `far` nearer than the clear day’s is read as more haze, by Koschmieder’s 2 % contrast at that distance. The last 28 % before `far` still fades the ground into the sky, so the streamed leaves end unseen.

Under a deck the horizon is greyed and darkened in the dome and in the fog alike (`weathering.js`’s `overcastLow`).

## Consequences

- Distance pales in layers: haze lies in low ground, a ridge stands out of it, and from high up the ground below is seen through thin air. Rain closes in as an exponential, not a wall.
- It is not Astra’s march. There is no in-scattering integral (the sky’s colour stands in for it), no shadowed air under a cloud, and no planet’s curve. The mix is done after the tone map, on the screen’s numbers, as the fog always was here; in linear light before it is owed with the flight’s move onto a chain.
- A clear planet’s far ground now shows to the end of its leaves, where the linear fog hid the last third. What streams in there is seen sooner.
- One more `exp` a colour a fragment on every lit material. Not measured on a graphics chip.
- Proved in `proofs/Proofs/Aerial.lean`.

## Revisit when

The flight draws through a chain (a depth buffer to march against), or a frame time on a real chip says the fog’s sums cost what a march would.
