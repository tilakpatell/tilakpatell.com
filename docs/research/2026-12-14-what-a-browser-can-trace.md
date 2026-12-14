# What a browser can trace, what the site traces, and the order to trace more

## Question

The owner, 2026-12-14: “Add proper ray tracing and lighting detection. … add proper reflection and lighting.” Before that, 2026-12-11 (“improve the physically based rendering (PBR), global illumination, and real-time reflections … very fast but also very good”) and 2026-12-13 (“make the best possible lighting we can in the universe”). So: what can be ray traced in a browser in December 2026, on WebGL 2 and WebGPU with three r186; what does the site trace already, and where; and what should the universe map trace next, in which order. “Lighting detection” is read as the light finding what it should hit and what stands in its way: shadows from the right casters, reflections of what is really there.

## Findings

**No browser has hardware ray tracing.** WebGL 2 has no ray-tracing extension. WebGPU’s shipped feature list has none either: ray queries and acceleration structures have been discussed in the GPU for the Web group’s issues since 2021 and are not in the specification or behind a flag in a shipped browser (the specification’s feature list and the group’s tracker, as read for this note). So “ray traced” on a web page means rays followed in an ordinary shader, against one of three things:

1. **The depth buffer** (screen-space): reflections (SSR), global illumination (SSGI), ambient occlusion (GTAO), contact shadows. Cheap and general, and blind to anything off the screen or behind the front surface.
2. **Analytic shapes**: a ray against a sphere, a plane or a box, in closed form. Exact and nearly free, for the few things that are those shapes: a planet, a moon, a star, a ring’s plane.
3. **A bounding volume hierarchy in a texture**: a model’s triangles in a tree, walked per ray in the fragment shader. `three-mesh-bvh` (MIT) does this for three and ships the GLSL; three r186 itself has none. True traced self-reflection and self-shadow, at the cost of a loop of texture reads per ray.

**What three r186 gives on each renderer.** On the node renderer (WebGPU, or its WebGL 2 fallback): `SSRNode`, `SSGINode`, `GTAONode`, `TRAANode`, `DenoiseNode` (`three/addons/tsl/display/`). On the classic renderer: `SSRPass`, `SAOPass`, `SSAOPass`, `GTAOPass` (`three/examples/jsm/postprocessing/`), each wanting a normal target or a second draw of the scene. Neither has a BVH.

**What the site traces today.**

| where | what | kind |
| --- | --- | --- |
| the galaxy’s surfaces and the worlds on the node renderer (`src/lib/three/light/passes.js`, `post.js`’s `passesFor`) | SSGI (High: medium, Ultra: high, temporal), GTAO, SSR under roughness 0.4 | depth buffer; WebGPU only (`CANNOT` keeps SSR and TRAA off the node renderer’s WebGL 2 fallback) |
| the black holes (`src/components/universe/holeLens.js`, `holeTrace.js`) | each pixel’s ray bent round the hole, its shadow and disk | analytic, in a full-screen pass |
| the deep-space giant with a ring (`deepspaceShaders.js`’s `RING_SHADOW`) | one ray against the ring’s plane | analytic |
| the map’s models, baked once (`src/lib/three/light/aoBake.js`, `scripts/bake-ao.mjs`) | ambient occlusion by rays over the hemisphere, against a tree of the model’s triangles | a BVH, offline: the result is a vertex attribute |
| the ship (`keyShade.js`, `worldShadow.js`) | a world’s shadow on the key: one cone to the star’s disc against the worlds’ discs, at the ship only | analytic, once a frame in JS |
| the cockpit (`boxReflect.js`) | a reflected ray to the walls of the cabin’s box | analytic (a box) |

The universe map itself is drawn on the **classic** renderer (`src/components/universe/post.js`, an `EffectComposer`), so none of the node chain’s SSR, SSGI or GTAO reaches it. Its HDR target has a depth texture, but no normal target. Its reflections are a cube probe taken round the ship a face a frame (`skyReflect.js`) and the sky’s environment; its shadows are one shadow map round the ship (`heroShadow.js`) and the key dimmed by the eclipse at the ship.

## What the site should take

In order of what shows most for what it costs, on High and Ultra, off by touch:

1. **A world’s shadow from each lit point** (analytic). The cone from a point to the key star against the two or three nearest worlds, in the finish every lit material on the map is taught (`src/lib/three/light/traced.js`): a station or a ship behind a moon goes dark though the pilot is in the sun, and one in the sun stays lit though the pilot is in a moon’s shadow. The key already dimmed at the ship is undone first, so nothing is shadowed twice. Built with this note.
2. **The worlds in a hull’s reflection** (analytic). The reflected ray of a glossy face against the same spheres, its cone as wide as the roughness makes it, each world covering its share of it: a world shows sharp in polished metal though it is off the screen and blurred on brushed metal, worked out, so nothing is sampled and nothing crawls. Built with this note. The probe still gives everything else (the stars, the sky, other hulls).
3. **A ring’s shadow on its planet** (analytic: one ray against the ring’s plane, as `RING_SHADOW` has it). The home map’s ringed worlds are in `planets.js`, which an open pull request holds; next.
4. **Screen-space reflections and contact shadows on the map** (depth buffer). They need the map’s normals: a normal target written beside the colour (a second draw target on the same pass) or normals rebuilt from the depth. Then a march against the depth toward the key for contact shadows where hull meets hull, and against the reflected ray for SSR, falling back to the probe and to item 2 where the ray leaves the screen. A second pull request.
5. **A hero ship’s self-reflection and self-shadow against a BVH of its hull** (Ultra), with `three-mesh-bvh`, its stack page and a decision first. Only once 1 to 4 are in and timed on a real chip.

Every number of each is in one table (`TRACE` for 1 and 2), and none has been timed: the container draws in software, so each is owed a time on the owner’s machine with `scripts/perf-probe.mjs`.
