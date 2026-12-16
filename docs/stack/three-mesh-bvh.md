# three-mesh-bvh

**Version** ^0.9.1 (`package.json`, a dev dependency) · **Page owner** `scripts/light/` · **Decision** [the reference renderer](../decisions/2026-12-16-a-cpu-path-tracer-is-the-lights-reference.md)

## What it is, and why it is here

A bounding volume hierarchy for three’s meshes, by Garrett Johnson (MIT): it answers which triangle a ray hits first in a mesh of a million triangles in microseconds. The reference renderer (`scripts/light/`) traces light through a ship’s own mesh with it; without it the renderer would carry a hierarchy of its own, and its bugs.

## Where it is used

- `scripts/light/trace.mjs`: one `MeshBVH` over every triangle of the scene, built once, read by every worker (`raycastFirst` for a path’s next hit, `raycastFirst` again for a shadow ray).

It never ships to a visitor: nothing under `src/` imports it.

## How the site uses it

- The geometry is one non-indexed `BufferGeometry` in world space (the loader in `scripts/light/glbScene.mjs` flattens nodes and GPU instances), so a hit’s `faceIndex` is the triangle’s row in the scene’s own arrays (normals, UVs, material).
- Built with `strategy: SAH`, `maxLeafTris: 4`: slower to build, fastest to trace.
- Side: both. A hull is a shell; the renderer picks the side by the ray.

## What the site does not use, and why

- Its GPU structures (`MeshBVHUniformStruct`) and `three-gpu-pathtracer`, which is built on them: the reference runs in Node on the CPU, so it runs the same in CI, on a laptop and on the owner’s desktop, and every term of its light is the site’s own tested code (`src/lib/light/bsdf.js`), not the library’s, whose surface is shaped to match three’s, the thing under test.
- Its accelerated raycast for three’s `Raycaster` (`acceleratedRaycast`): the site’s picking does not need it.

## Rules

- A dev dependency only: `scripts/light/` imports it and no file under `src/` does (the measure’s `stack-pages` holds the row; nothing holds the import, said here).

## Upgrading

`npm i -D three-mesh-bvh@<version>`, then `node scripts/light/bench.mjs --quick` and `npx vitest run scripts/light`. Last upgrade: none; added at 0.9.1 on 2026-12-16 (0.10.1 was a week old).

## Gotchas

- `raycastFirst` takes a `Ray` and a side; it returns `null` past `far` only when `far` is passed, so a shadow ray to a star passes `Infinity` and one to a point passes its distance.
