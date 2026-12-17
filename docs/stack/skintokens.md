# SkinTokens

**Version** commit `273b691d` of `VAST-AI-Research/SkinTokens` (12 May 2026), checkpoint `grpo_1400` · **Page owner** `scripts/rig-weights.mjs` · **Decision** [fingers on the Meshy skeleton](../decisions/2026-10-08-fingers-on-the-meshy-skeleton.md) (the skeleton it must keep)

## What it is, and why it is here

An auto-rigger: given a mesh, it writes a skeleton and per-vertex skin weights in one pass, or only the weights for a skeleton it is handed. The site uses it to bend models that came as one still mesh, and to re-weight rigs that tear, without hand weighting in Blender. Without it a still figure gets `scripts/auto-rig.mjs`'s weights by distance to a bone, which crease at the joints of anything not shaped like a person.

It is not a package and nothing the browser is served imports it. It is installed outside the repo, on the desktop with the GPU: `C:\Users\tilak\src\SkinTokens`, a Python 3.11 environment in its `.venv`.

## Where it is used

- `scripts/rig-weights.mjs`: `prep` writes a plain copy of a site file for it to read (Blender, which it reads through, cannot open meshopt); `put` lays its output's weights, and for a creature its bones, on the site's own file.
- `scripts/rig-census.mjs`: which files need it (the audit).
- `scripts/skin-clip-check.mjs`: whether its weights beat a file’s own, joint by joint, over every clip the shared library can play on the figure (277, as the site retargets them), by stretch, squash, how far the skin pulls into the bone and the share of triangles a fold turns inside out (the dark cracks a picture shows), each vertex counted in the region of the bone it lies nearest, so both files are judged by the same regions; `scripts/skin-shot.mjs` draws the worst of those moments on both files side by side (`scripts/preview/skin-shot.html`).

## How the site uses it

- **Humanoids keep Meshy's 24 bones** and the 254 clips written on them: it is run with `--use_skeleton --use_transfer` on the plain copy of a file already on that skeleton, and makes the weights only.
- **Creatures and other non-humanoids** get its own skeleton (`--use_transfer`), then an idle from `idleOf` in `scripts/rig-weights.mjs`.
- **Its output is read, never shipped.** `put` keeps the site file's mesh, maps, materials, UVs, size, place and clips, and takes only `JOINTS_0` and `WEIGHTS_0` (and the joints, for a creature) by nearest vertex; it refuses an output whose mesh sits off the file's by more than 0.5% of its size.
- Run, from its folder: `.venv\Scripts\python.exe demo.py --input <plain.glb> --output <out.glb> --use_transfer [--use_skeleton]`.

## What the site does not use, and why

- **flash-attn.** It does not build on native Windows. A local shim in the environment's `site-packages/flash_attn/` answers its one call with PyTorch's `scaled_dot_product_attention`, and the transformer is loaded with `attn_implementation="sdpa"` (`src/model/tokenrig.py`, `src/server/spec.py`): the same maths, no custom kernel.
- **Its training data** (`download.py --data`): not needed to rig.
- **Its Gradio demo**: the command line is enough.

## Rules

- Never replace a site model with its output: `put` onto the original, and compare before and after (size, place, materials, maps, rest pose, mid-clip) before a file is committed. Held by `put`'s fit check, by `scripts/skin-pose-check.mjs` on the result, and by `scripts/skin-clip-check.mjs <site.glb> <after.glb>` over every clip the figure can play.
- A rig that already works is not re-rigged. Nothing enforces it; `scripts/rig-census.mjs` says which work.
- One single-model run at a time while the owner's game holds the GPU (it needs about 14 GB); batches wait for the card. Nothing enforces it.

## Upgrading

`git pull` in its folder, then the four local changes again (below), then one known file through `prep`, the rigger and `put`, compared with the last. Last upgrade: not recorded; record the next one here.

The local changes, on 16 December 2026: the flash-attn shim; `sdpa` for `flash_attention_2` in the two files; `wait_for_bpy_server(timeout=240)` in `demo.py` (its Blender helper took longer than 30 s to start beside the model's load); `scipy` installed and `diffusers` pinned to 0.35.2 (0.43 dropped the `LayerNorm` it imports).

## Gotchas

- Its weights are MIT (the Hugging Face card, `VAST-AI/SkinTokens`); the language model's config it downloads (`Qwen/Qwen3-0.6B`) is Apache-2.0.
- `uv venv --python 3.11` failed on this desktop (it could not make the minor-version link); the venv was made from the full path of the Python uv had downloaded.
- Handed Meshy’s skeleton, it may drop a leaf it finds nothing to weight (Rick’s and Morty’s `head_end`, the tip of the hair) and keep the rest in order: `put` matches its bones to the file’s by order and place (`matchInOrder`) and leaves that joint with no vertex.
- `node scripts/rig-weights.mjs weld <site.glb> <out.glb>` gives vertices that stand together one weighting, so a seam cannot open. Meshy’s own weights on Rick, Morty, Walt and Jesse already agree at every such place (0 of 3,400 to 7,200 changed): their cracks are folds, not seams.
- Neither weighting wins everywhere: on Rick and Walt its right hand stretches into a blade, while it closes the cracks the old weights open at the hips and shoulders. `node scripts/rig-weights.mjs merge <site.glb> <put.glb> <out.glb> --keep RightHand,…` keeps the file’s own weights in the regions named and its weights elsewhere, eased over a band 1.5% of the height wide (`keepShare`), with the regions drawn as `skin-clip-check` draws them.
- Its loader goes through Blender (`bpy` 5.0), which drops a file's meshopt, quantization and extensions: hence `prep` before and `put` after.
