# Ice worlds: glaciers, moraines and crevasses by the fall line

## What was asked

The owner, 2026-12-16, of a generated ice world (Kora, `u1:mw:0:6`) flown at 8 m: “it looks like a painted texture for the ground”, and to every terrain lane: photoreal, like AAA games, “even though these worlds are generated they are still subject to the size of the planet which is data we have”. The Astra coordinator gave this lane Kora's glaciers, moraines, crevasse fields and rock outcrops by cause, down to the scale of the eye, built beside the current and compared on Kora at 2 km, 100 m, 8 m and standing.

## What is there today

With #3032 and #3056 (behind `landforms`): ice ridges and cracks along stress arcs, sastrugi by the wind, and crevasse fields on rough provinces, opened across one direction fixed for the world. Nothing knows which way the ground falls, so no ice flows: a crevasse field does not turn with its valley, and there are no glacier tongues, no moraines and no bare rock where ice cannot hold. Kora's second difference at #3056: 12.9 cm at 1 m, 86 cm at 8 m (the checklist's bar is 2 cm and 20 cm).

## The design

1. **The fall line, from the relief.** `reliefAt` and `trReliefDetail` already sum each octave's gradient (`D`). Turned back to the world frame and taken tangent to the ground, it is the relief's downhill direction and its slope; it is passed to the forms (`formsAt`, `trForms`) as `fall`. Asked of the terrain lead, whose file `relief.js` is.
2. **Flow.** On an ice world, ice flows where the fall is steep enough for its thickness to shear it: a flow strength from the slope (none under 2 degrees, full by 8) over the rough provinces, as glaciers flow from highlands into valleys.
3. **Crevasses by the fall line.** The crevasse field already made turns to open across the flow (transverse crevasses), and where the slope steepens past 12 degrees it becomes an icefall: the slots wider, closer and broken into blocks (seracs) by a second set along the flow.
4. **Moraines.** Where flowing ice meets still ice (the flow strength's edge), a lateral moraine: a ridge of debris 4 to 15 m high and tens of metres across, along the flow, with a field the surface reads to colour it as rock rubble. Medial moraines where two flows join are left for later.
5. **Rock outcrops (nunataks).** Where the relief stands steepest and highest (over about 25 degrees), ice cannot hold: a field the surface and cover read as bare rock, with a stepped profile in height (benches by frost-shattering), so rock is a form, not paint.

Each is a point function of the relief's lattice position and `fall`, the same on the CPU and in the shader, behind `landforms`.

## How it is checked

- `src/astra/tests/coldforms.mjs`: crevasses open across `fall`; no flow on flat ice; a moraine stands where flow meets still ice; no step along 12 km at 12.5 cm; under the bound.
- `node src/astra/tests/landforms-gpu.mjs` by hand: the shader against the CPU with `fall` from both.
- Kora's numbers against the checklist (`docs/health/WORLD-GENERATION.md`, lines 2, 3, 9), and a PICTURE REQUEST at 2 km, 100 m, 8 m and standing, old against new.

## Not in scope

Ice and snow materials (the ground-up-close lane), the march (the Astra coordinator), medial moraines, ogives and a flow field integrated across a whole ice sheet (a bake, if ever; see the decision on causes over noise).
