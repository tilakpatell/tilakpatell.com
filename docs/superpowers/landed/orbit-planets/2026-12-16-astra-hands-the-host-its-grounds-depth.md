# Astra hands the host its ground's depth (host-depth, off)

**Astra hands the host its ground's depth** (2026-12-16, `claude/astra-hands-its-ground-depth`, stacked on #3141). With `host-depth` and a host's planes, the frame Astra hands the host's hook carries `groundDepth`, `{ texture, planes, size }`: the cloud pass's depth target (`src/astra/cloudpass.js`'s `depth()`), which holds the ground as the planet program wrote it between the host's planes, the size of the frame. Null without the cloud pass. Off, nothing changes.

- Why. The default frame's depth cannot be read, and the ground lighting lane's screen-space shade (#3145, R22) rebuilds each pixel's ground point from Astra's depth to look it up in the site's shadow map; until it has this, its shade rides the leaves (#3134), which `host-depth` leaves undrawn.
- Tests: `src/astra/tests/depthplanes.mjs` (the getter, and the frame's `groundDepth` set before the hook only from the uniform `host-depth` makes).
