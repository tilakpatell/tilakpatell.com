# Tatooine's land, slice 1: the route, the fence and the ground

**Tatooine's land, slice 1** (2026-12-16, `claude/tatooine-land`, #3239). Tatooine is built from scratch as a standalone world, on the owner's ruling (#3001, comment 7775362922). This slice is its first code on `main`:

- **The route.** `#/tatooine` is a full-screen canvas, held off phones as one of `UNLISTED_WORLDS`. The site's footer is left off.
- **The scene.** `src/tatooine/world/` holds a WebGL2 renderer with reversed depth, a camera from 0.1 m to 300 km, flight by keys and drag, named proof views, and the `window.__tatooine__.snap()` hook. It picks up the light lane's `createTatooineLight` and `createLife` through `import.meta.glob`, so land, light and life draw together with no glue.
- **The fence.** `src/tatooine/fence.test.js` allows only three.js, `src/tatooine/` and Astra's generators.
- **The ground.** `src/tatooine/land/` draws it with a CDLOD quadtree: 16 m leaves, a 262,144 m root, and morphing so no crack shows. The grid sits over a Catmull-Rom bicubic height field with value-noise detail, and both have GLSL twins. The normal is computed at every pixel from the true surface. `tatooineGround(x, z)`, `tatooineHeight` and `groundAllows` serve the other lanes.

| Measured (software GL, Low, 960×540) | |
| --- | --- |
| Patches drawn | 132 at the pan, 164 at 100 m, 67 at 1 km, 136 at the crest |
| Tests on `src/tatooine` at merge, with the light lane's | 110 |
| Health budgets raised, with the reason in the commit | `glsl-sites` +2 (676 with `main`'s), `renderers` +1 (10) |

The land in this slice is a stand-in. The bake is slice 2 (#3243).
