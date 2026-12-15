# Astra's lava crust and cracks

**Astra's lava crust and cracks** (2026-12-15, `claude/astra-lava-crust`, after #2604). Under the `lava` switch, a traced channel's surface is crust plates with cracks between them, both from the cooling model rather than painted.

- `src/astra/lavaflow.js`: `crustThickness` (Hon et al. 1994: 0.0779 sqrt(hours) m), `crustSurfaceT` (conduction up through the crust balanced against radiation and the air, by bisection: about 930 K at a minute, 650 K at an hour) and `crustAge` (from the traced cover, the speed and the place across the channel). Constants in `lavafamilies.js` (`CRUST`).
- `src/astra/lavashade.js`: `lavaCrustT` and `lavaCrustAge`, the same solve; `lavaPlates`, a crack network a few metres a plate (0.4 of the channel's width, 1.5 to 12 m) carried with the skin, cracks as wide as the open share asks and filtered over the pixel. Cracks near the margins run up to 60 K cooler.
- Tests: `src/astra/tests/lavaflow.mjs` holds the crust's growth, its top temperature at a minute and an hour, that it never warms with age, that an older and slower surface is older, and the shader's solve against the CPU's within 2 K.
- Pictures: `docs/superpowers/evidence/astra-lava/2026-12-15-crust.md`; High and Low differ by 0.79 of 255.
