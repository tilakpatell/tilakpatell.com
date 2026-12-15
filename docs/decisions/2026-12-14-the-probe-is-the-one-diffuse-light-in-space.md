# In space, the light probe is a hull’s one diffuse light, and the sky’s own light sets its level

## Context

The map lit a hull’s shade three ways at once: the `LightProbe` (`components/universe/spaceLight.js`: the sky’s glow at the ambient’s level, the nearest worlds’ lit sides on top), the environment round the ship (`skyReflect.js`’s cube, whose irradiance three adds to every standard material as well as its reflections), and, under the house look, the finish’s fill in the shade. The owner’s photoreal rule (`docs/health/RULES.md`) wants light from the scene’s own sources and sky, and the one-picture lane is to retire the map’s `AmbientLight` and its non-star fill (`lighting.js`), which the probe took its level from. Two lanes, so the order and the split were agreed between them (2026-12-14): the traced-light lane makes the probe able to stand alone first, the one-picture lane then takes the ambient away.

## Decision

The probe is the one diffuse light in space: its level comes from the sky’s own light where the scene hands it in (`createSpaceLight`’s `skyLevel()`), and then the cube’s diffuse is taken off every material the finish teaches (`finish.js`’s `uSlEnvDiffuse`, 0), so the cube lights reflections only. Without `skyLevel` nothing changes (the ambient’s level, the cube’s diffuse on), and indoors keeps the ambient. A material the picture marks (`userData.picture`) is taught as one the house look takes on.

## Consequences

Once the one-picture lane passes `skyLevel`, a hull in deep space is lit in its shade by starlight and the worlds near it, once, and goes much darker far from any world than it is today; the traced worlds (`traced.js`) and the probe’s worlds’ sides are what light it near one. Until then the picture is as it was. The finish’s fill in the shade rides the house look’s shade line and has nothing to ride under the picture: there, stone is lit by the probe as everything else is.

## Revisit when

A shade far from every world reads as black on the owner’s machine (the sky’s level, not a fill, is then what to look at); or the map moves to the node renderer, where the environment’s diffuse and specular can be split without a shader edit.
