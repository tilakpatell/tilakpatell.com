# One scatter on a named world: the owner's

**One scatter on a named world: the owner's** (2026-12-16, `claude/astra-scatter-one`). The Astra planet lead found two rock scatters on one ground at 8 m over Hoth: Astra's own (`src/astra/rocks.js`, 51,802 triangles in 24 draw calls) beside the flight's.

- **Why.** A named world's rocks, debris and spires are the owner's clutter, carried whole and never dropped or restyled ([the design](../../specs/2026-12-15-named-worlds-on-astras-ground-design.md), its line on what stays). Astra's rocks are not his, so on a named world they stand down and his are the only scatter. A generated world carries no clutter (`hosted.js`), so Astra's rocks are its only scatter, as before.
- **How.** `src/astra/render.js` asks `host.scatter(world)` before it draws its rocks, and draws them when a host does not say. The hosted flight answers with `hosted/astra.js`'s `astraScatters`: no on a world with `named`.
- **Held by** `hosted/astra.test.js` (Hoth's named world says no; its base, a generated world, says yes).
- **Not done.** Hoth's own pieces still stand on the flight's 4 m and 8 m leaf triangles rather than Astra's smooth ground, so some float or sink; that is the lead's collision ground. The box-like look of Hoth's kit rock is the owner's model and is not changed here.
