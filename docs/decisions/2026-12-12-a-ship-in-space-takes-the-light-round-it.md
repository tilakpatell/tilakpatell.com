# A ship in space takes its light from a probe of the sky and the near worlds, its own shadow and its models’ baked occlusion, on one probe the sky shares

## Context

The owner, 2026-12-11: “improve the physically based rendering (PBR), global illumination, and real-time reflections … Make the lighting very fast but also very good”, after Battlefront (`bf2-web`). On the map a ship was lit by a key, a flat fill and one `AmbientLight` the same from every side; it reflected a small made-up room; nothing on it cast a shadow or darkened a crease. three r186 already shades as Battlefront does, so the gap was in what goes into the shading. The long version, with what was measured, is [the design](../superpowers/specs/2026-12-11-space-light-design.md).

Three choices were weighed:

- the world’s light as a probe of nine numbers a colour, or the ambient left flat and the worlds added as lights. A light a world costs a program change as worlds come and go; a probe costs none.
- one shadow map round the ship you fly, or cascades over everything near. Worlds already shade the key analytically ([that decision](2026-12-11-a-world-shades-the-key-by-its-disc.md)), so only the ship on itself was missing.
- occlusion baked into the models offline, or screen-space occlusion. In space a screen-space ray mostly leaves into black.

## Decision

A `LightProbe` takes the ambient’s place: the sky’s glow at the ambient’s level, the two nearest worlds’ lit sides on top, windowed so it never rings below black. The `AmbientLight` stays, hidden, as the value others read. The key casts a shadow from the ship you fly only, fitted round it every frame (mid and up). Each model carries its occlusion in its GLB, baked with back faces let through, and its ambient is lifted by its mean so its average stays. The reflections are #1972’s one probe (`skyReflect.js`), stepped by the space light just after the frame is drawn. The engines and the blasts light the ship from a fixed pool of point lights.

## Consequences

No program changes mid-flight: the probe, the shadow map and the pool are set at the start for the tier, and the dev switch turns each off by a uniform or an intensity. The shadow draws the ship once more (on the Falcon at high, two draws and 38,505 triangles into the key’s depth map); a capture frame draws the scene into one cube face more. On low the probe’s light (the sky’s alone), the finish and the baked occlusion are on, and no more. The maths is proved in `proofs/Proofs/SpaceLight.lean`. Everything was seen in software GL only; frame times on a real GPU are still to be measured.

## Revisit when

`universeStress` on a real GPU shows a tier over its frame; a model is cut whose plates the back-face rule lets too much light through; or WebGPU’s renderer takes over the map, whose own probes and shadows could carry this.
