# I2P placement source

I2P tile placement uses the checked Python source under `scripts/houdini/world/placement/` and the desktop recipe under `scripts/houdini/world/recipes/tatooine/placement.json`. The recipe and its existing consumers retain the published desktop bytes.

The caller pins the exact checkout digest of `source_lock.py` before execution. `verify_source()` validates the same-tree checkout against 13 source and recipe rows. Each row admits exact LF Git blob bytes or exact CRLF checkout bytes. The aggregate is SHA-256 of the compact, sorted JSON map of source paths to LF digests.

Placement reads staged height and the available rock, talus, gravel, sand, silt, pavement, salt, ledge, flow and deposit masks. The caller binds the staged metadata and height, each present mask and each declared absence, the prototype catalog, and the three generation outputs `rocks.npz`, `plants.npz` and `tile.json`. These are per-generation inputs and outputs. The caller also pins the resolved model dependencies for publication.

Call `tile_usd.main(layer_dir, out, slope_tile=staged_tile)` for I2P. The writer checks that staged `meta.json` and `height.npy` match the placement frame and contain usable heights before opening the stage. Keep the original tile provenance in `tile.json`. Existing direct calls retain their optional positional root and legacy slope behavior.
