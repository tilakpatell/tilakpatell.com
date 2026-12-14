# The map's light is traced against the worlds as spheres first, in the finish, before the screen and before a tree

## Context

The owner, 2026-12-14: “Add proper ray tracing and lighting detection … add proper reflection and lighting.” No browser has hardware ray tracing; a page traces rays in its own shaders, against the depth buffer, against analytic shapes, or against a tree of triangles in a texture ([the research](../research/2026-12-14-what-a-browser-can-trace.md)). The universe map draws on the classic renderer: its reflections were a cube probe round the ship and its shadows one map round the ship and the key dimmed by the eclipse where the ship is (`keyShade.js`). So a station behind a moon was lit while the ship was in the sun, and a world was never sharp in a hull, nor there at all once it left the probe’s last face.

Three ways were weighed:

- **the depth buffer** (SSR, contact shadows): the map has a depth texture but no normals; a world off the screen is not in it, and the worlds are what a hull in space mostly reflects and what shadows mostly fall from.
- **analytic spheres**: the worlds are spheres; the eclipse’s overlap of two discs is in the code and proved (`eclipse.js`’s `cover`, `proofs/Proofs/Shadow.lean`). Exact, no noise, a few dozen instructions a world, no pass.
- **a tree of the hull’s triangles** (`three-mesh-bvh`): a new dependency and a loop of texture reads per ray, for the one thing neither of the others has, a hull on itself.

## Decision

Spheres first. `lib/three/light/traced.js` traces from every lit point the finish teaches (`finish.js`), against the three nearest worlds drawn as balls: the cone to the key star’s disc for its shadow (the key’s dimming at the ship undone by `keyFix` so it is never laid on twice), and the reflected ray’s cone, as wide as the roughness makes it, for the worlds in its reflection laid over what the probe saw. High and Ultra only, off by touch, the reflection shed at the pace’s first step and the shadow at its second; the knobs are one table, `TRACE`. The screen’s rays (SSR and contact shadows, which want the map’s normals) come second, and the tree last, behind its stack page and a decision of its own.

## Consequences

A world’s shadow falls where it falls on the ships, stations and props, and a world shows in a hull sharp or blurred by its roughness, on or off the screen, with no pass, no draw and no noise. What is not a sphere casts nothing in it: a station’s spokes, a rock, another ship (the shadow map round the ship still has the ship on itself). The worlds and the belt’s rocks draw in shaders of their own (`bodyLight.js`, the belt’s), so a moon in a planet’s shadow is not darkened by this. A hull does not hide a world from its own reflection. It has been seen in software GL only; its cost on a real chip is owed (`scripts/perf-probe.mjs`).

## Revisit when

A chip shows it dear (`TRACE.casters` and `TRACE.rough` are the knobs); the map moves to the node renderer, where SSR and GTAO are there to take; or the screen’s rays land and something they cannot see is still missing, which is when the tree is weighed.
