# The budgets lane: the pack worlds inside their low and mid rows

Lane “bytes and draws on low and mid” of the Star Wars surfaces’ audit, 2026-12-06. Text and numbers only; every number here was measured in the cloud container in software GL (SwiftShader), so the frame times mean nothing and the counts (draw calls, triangles, megabytes) mean what they would anywhere. `VIEW=640x360` throughout: that page is `small` to the surface’s amounts (`surface/amounts.js`), so these are a phone-sized page’s counts at the tier named, as CI’s Worlds jobs’ are.

## How it was measured

```
VITE_ASSET_BASE=https://assets.tilakpatell.com npx vite --port 5188 --host 127.0.0.1
BUDGET=1 BUDGET_REPORT=1 QUALITY=<low|mid> VIEW=640x360 JSON=1 PHASE_WAIT=1500000 node scripts/galaxy-check.mjs surface <world>
```

With that asset base the ten 2017 level packs load from the public bucket. Two ways of counting are kept apart:

- **the script’s own** (as above): the frame counted once the level’s first round of cells is in. This is what a baseline is.
- **settled**: the same, with the count held back until the level’s draws, maps and bytes have stopped changing for a minute (a local patch of the script, not committed). Its megabytes include the level’s whole visit, so they read higher than the script’s own; compare settled with settled only.

`DIAG=1` gives one frame’s draws by the scene’s top groups: `life` (the world’s people and creatures, `surface/actors.js`), `ground` (the ground war’s soldiers, `surface/ground/groundFigures.js`), `level` (the pack), `things` (the site’s placed models).

## Defect 1: the low tier downloads the game’s full bodies

Not reproduced on main. Utapau at `QUALITY=low` passes, 25.5 MB of 45, fetching `obiwan.lod1.glb` 4.30 MB and `luke.lod1.glb` 3.59 MB and neither full body; low and mid give a hero its `.lod1` alone (`lib/three/walrus.js`’s `cutsToLoad`). High fetches both, the light cut first and the full one swapped on as it lands (Obi-Wan 4.3 + 15.4 MB, Luke 3.6 + 13.2).

The reported 54.2 MB was reproduced another way: a `git worktree` whose `node_modules` is a symbolic link to another checkout’s. Its dev server answers 403 for the decoder files under the link’s real path, every light cut then fails to parse, `universe/footFigures.js`’s `gameFigure` falls back to the plain cut (downloaded, and failing the same way), and the figure is skipped (`[surface] obiwan skipped: … no model`). Utapau at low there: 54 MB, the heroes missing from the picture and the counts. A second worktree wants real files: `cp -al <checkout>/node_modules <worktree>/node_modules` (hard links, seconds), never `ln -s`.

## Defect 2: the pack worlds at low and mid

The figures (below) and the level’s share were the causes. Tables to follow as the after-runs land.

## Defect 3: the figures, a mesh a body part

To follow.
