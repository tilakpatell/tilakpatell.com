# A supernova remnant is drawn as its solved sheet, not a volume

## Context

The Houdini space lane ([the design](../superpowers/specs/2026-12-16-houdini-space-design.md)) puts a solved shell in the Veil (`deep.js`’s `veil`, 50 light-years) and in every generated remnant. An old remnant’s light is a thin rippled sheet: the shock is bright only where it is radiative, and a sheet is brightest edge on, so what the eye sees is the sheet’s folds as threads with black sky between them. Today’s Veil is marched like the other clouds. From inside it costs 37.8 ms on the GPU at 3840 × 2160 Ultra on the RTX 5090; near the shell it shows as a strip cut by its slot’s edge.

Three ways to hold a shell were tried in a lab page (`scripts/houdini/space/remnants/lab/`), the same sheet each way, from three cameras, at 4K with GPU timer queries:

| how | sharp at 100 % | GPU ms | folds |
| --- | --- | --- | --- |
| two 8K radius maps, crossed per pixel | yes | 1.4 to 3.7 | no: one radius a direction |
| a 512³ volume, marched | no: a voxel is 0.0041 of the radius, about 70 pixels at the near camera | 0.5 to 1.2 | yes, blurred away |
| the solved surface, rasterised | yes | about 0.6 from every camera | yes, where the solve folds it |

## Decision

A remnant is the surface its solve leaves (`shell_solve.py`: a thin shell driven by its hot bubble, sweeping up a clumpy medium), stored as geometry images, a cube-sphere of six faces of n × n points in a 3 × 2 atlas, its positions in 16 bits over a box, and drawn by `src/components/universe/nebula/remnant.js` once per line ([O III], H-alpha, [S II]), each pushed back along the normal by its cooling lag, added one-to-one. A level draws every other point of the next (513, 257, 129): the same sheet, fewer triangles.

Not chosen: the radius maps (a sheet that folds back over itself has more than one radius a direction, and the folds are the picture); the volume (it blurs the threads at any size the site can carry).

## Consequences

- With `?remnant=<member>` the Veil’s march gives way to the sheet; its stars stay. Off by default until the deep-space lane agrees the hook.
- Measured at the Veil, 4K Ultra, the first solve (n = 129): GPU 3.72 ms far, 3.34 near, 6.76 inside, against 5.10, 7.27 and 37.82 today.
- A sheet has no thickness: it is lit as light over |cos| of the angle it is seen at, capped (`REMNANT_LOOK.edge`). Its look depends on the solve folding it; a smooth solve draws a soap bubble.

## Revisit when

A remnant needs gas that is not a sheet (a young remnant’s filled ejecta, a pulsar wind nebula): that part is a volume of its own, beside the sheet.
