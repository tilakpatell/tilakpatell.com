# World factory

The factory writes a draft `world.factory.v1` manifest and plans the eight production steps. Generated manifests and tile payloads belong with the world assets. The browser loads them on demand. The CLI does not publish.

## Start a world

Run from the repository root with Node 24. Replace `tatooine` with `hoth`, `naboo`, `mustafar`, `coruscant`, `endor`, `bespin` or `kamino`.

```sh
node scripts/world-factory/index.mjs init --world tatooine --file world.manifest.json
node scripts/world-factory/index.mjs validate --world tatooine --file world.manifest.json
node scripts/world-factory/index.mjs plan --world tatooine --file world.manifest.json
node scripts/world-factory/index.mjs audit-ktx2 --world tatooine --dir public/textures/tatooine
```

Without `--file`, the CLI looks for `<world>.world.manifest.json` in the working directory. If absent, validate and plan identify the built-in template as their source. Init refuses to overwrite a file. Replace template dimensions, URLs and placeholders with the author's measured data before release. Validation checks structure. Asset availability, image parity and performance require separate measurements.

## Prepare assets

- Audit reports estimated texture residency from dimensions, mip levels and target block formats. Add `--encode` to request conversion. Check per-file codec availability and results before publishing. Encoded file size and GPU residency are separate measurements.
- `packV003.mjs` exports `encodeV003Tile` for typed channels and `packV003` for conversion. A 12-byte little-endian T3TL header carries the version, raw or Zstandard codec, edge length and uncompressed byte count. `packV003` writes version 4 by default: a 16-byte header whose byte 12 flags two optional half-resolution RGBA8 streams after the eight planes, the wind (`w.png`) and the wear (`e.png`'s dust, streak and drift with `v.png`'s fresh rock). `version: 3` writes the old tiles byte for byte. The layout in `src/tatooine/land/v003Tile.js` fixes channel order. Area occupies the high nibble and physics the low nibble of each categorical byte.
- Run `python scripts/world-factory/packInteriors.py collision.npz portals.json output-directory` with NumPy. Use the unified author export. Serve its portal metadata and each site's gzip-compressed TC01 mesh together. The loader accepts HTTP decompression or gzip bytes. The file stores XYZ float vertices and separate walkable, ceiling and wall triangle indices.
- Check every stage of `plan` before release. Record reference hashes and measured performance in the parity section. Keep generated assets outside the client bundle.
