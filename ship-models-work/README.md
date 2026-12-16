# Ship models (Meshy) lane: work records

Never merged. The lane's state for a session on any account; the live summary is the "Ship models (Meshy)" comment on issue #2900.

- `records/meshy-tasks.json`: every image-to-3D task (name → task id, the pictures sent, prompt, texture text, settings, credits). `records/retex.json`: every re-texture task.
- `requests/batch*.json`: requests as sent (image paths are relative to the scratch `gen/` folder; the guide pictures were prepped from the wiki stills listed in `records/refs-<ship>.json`, plus renders of the site's old model by `tools/shoot4.mjs`).
- `records/sketchfab-<ship>.json`: Sketchfab models downloaded as guides (uid, author, licence).
- `records/fleet-ranked.tsv`, `fleet-audit.jsonl`: step 1's ranking and every ship's triangles and map sizes.
- `tools/`: `meshy-q.mjs` (submit/status/fetch; run with `MESHY_API_KEY=x NODE_USE_ENV_PROXY=1`, the proxy injects the key), `retex-task.mjs` (re-texture a Meshy task), `retex-model.mjs` (re-texture an outside mesh: it smears, do not use), `shoot4.mjs` (four views + audit), `fit.mjs` (turn, scale and centre a new GLB onto the old file), `wook.mjs` (a Wookieepedia page's pictures).
- Pack an accepted one: `node scripts/gen3d/web.mjs fit/<ship>.glb ship-<ship> --what "…" --engine Meshy --ultra`, then the handover's `tools/fixlo.mjs`, then fix its credit line (see #2936).

## Surfaces to docs/health/GRAPHICS.md (added 16 Dec)

- `tools/aobake.mjs <in> <out> --size 2048 --dirs 128 --rough 0.25`: bakes ambient occlusion into the model's own UV layout (GPU, in this container's browser: UV-space position and normal textures, then depth from N directions over the sphere), sets it as the occlusion map, and raises roughness where occluded. Run it on each packed cut (Ultra and High 2048/128, plain 1024/96, lo 512/64). Check with `tools/aoview.mjs` (occlusion as the only colour): it must follow the form, not blotch.
- `tools/metal.mjs <glb> <k>`: scales metalness (paint is not metal: aim for a mean about 0.1 on a painted hull; `tools/mrstats.mjs` reads it).
- `tools/recolour.mjs <in> <out> "-modulate 80,100,100"`: ImageMagick over the colour map only.
- `tools/credits-merge.cjs`: in a merge, credits.json as the other side's file plus this branch's entries.
