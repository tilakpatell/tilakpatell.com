# Landform stamps take Houdini's landforms as a source

**The stamp builder reads Houdini's hand-shaped landforms beside Copernicus, MOLA and LOLA** (2026-12-16, `claude/astra-stamps-houdini`). It does this for the orchestrator's ASK on #3001 (7782762887), which sets the Houdini session on the owner's Mac a first batch of patches, each 1024² or 2048², north-up.
- **The reader.** `scripts/stamps/houdini.mjs` reads a landform's folder, `astra/houdini/<id>/` on R2 or a local copy of `claude/houdini-terrain-out`:
  - the JSON sidecar, as the ASK gives it;
  - the 32-bit EXR height in metres;
  - the PNG masks.
- **The EXR.** `scripts/stamps/exr.mjs` reads any channel name, FLOAT or HALF, uncompressed or ZIP; three's EXRLoader takes the other compressions. Its ZIP writer is held to three's loader, which reads its files the same.
- **A Houdini stamp keeps its own form.** It keeps its base (no tilt is taken out) and its `form` mask, and it is as fine as its source: 256, 512 or 1024 a side.
- **A new kind,** `chaos-terrain` (Europa's chaos on icy worlds), with its rule and a place in the icy defaults.
- **Measured** on a synthetic 1024² caldera: it builds in 2.9 s, at 1.35 MB gzipped (5.1 MB raw).
- **Tests:** `scripts/stamps/exr.test.mjs` and `houdini.test.mjs`, and `clean.test.js`'s hand-made source.
