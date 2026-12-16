# Houdini outputs for Tatooine (not for merging)

Binaries from `scripts/houdini/tatooine/` (PR #3274), made with Houdini 22.0.508 under an Education licence (**non-commercial**). These are meant to be moved to R2 under the same paths (`astra/houdini/<id>/`).

| Folder | What |
|---|---|
| `astra/houdini/tatooine-region/` | 24 576 m at 4097² (6 m): `height.exr` (float32, ZIP, metres above the lowest point, north-up), ten masks, `meta.json`, `relief.jpg` |
| `astra/houdini/tatooine-hero-3750-3300/` | the canyon hero tile, 2048 m at 1 m: height, masks, `scatter.npz` (441 k rock placements), `meta.json` |
| `astra/houdini/renders/` | every Karma render so far, numbered from worst to latest. The owner's verdict on the latest: still needs a lot of work. See `scripts/houdini/tatooine/HANDOFF.md` |

Load with `scripts/stamps/houdini.mjs` (`loadHoudini`). Scans are Poly Haven, CC0.
