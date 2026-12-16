# The Veil at Ultra in 4K from the desktop

Left by `claude/deep-space-9j-veil` (2026-12-16). The Veil’s sheet (`docs/superpowers/evidence/deep-space/2026-12-16-the-veil.md`) holds its Low frames at 3840 × 2160 and its measures on Low and Ultra; software GL in a cloud container takes about ten minutes an Ultra frame at 4K, so the Ultra frames and the film were asked of the owner’s desktop and were queued when the pull request was written:

| what | ref | run |
| --- | --- | --- |
| new, Ultra, from 8, 5, 3, 2 and 1.2 radii | `claude/deep-space-9j-veil` | `actions/runs/49703816465` |
| new, the film (6 radii to 0.9, 120 frames at 24 a second) | `claude/deep-space-9j-veil` | cancelled 16 Dec (one waiting run a lane); ask once the run above is read |
| old, the same frames | `claude/deep-space-9j-veil-old` (main at `b336fb005` with the branch’s look and film scripts; never merged) | cancelled 16 Dec, the same reason |
| old, the film | `claude/deep-space-9j-veil-old` | cancelled 16 Dec, the same reason |

To do: read each run’s summary (`result.json`: a software renderer, a lost context or a blank picture fails it), take the pictures from its artifact (`desktop-proof-<run id>`, `full/`), write each as a JPEG at its own 3840 × 2160 under a megabyte into `docs/superpowers/evidence/deep-space/veil-4k/` as `new-ultra-<radii>r.jpg` and `old-ultra-<radii>r.jpg`, add the two groups to the sheet in a dated file beside it, and send the films to the bucket (over a megabyte; `ACCESSKEY` and `SECRETKEY` were not bound in the session that left this). To ask again after `main` moves: `node scripts/desktop/proof.mjs script --ref main --script nebula-look --args "--quality ultra --nebula veil --size 3840x2160 --radii 8,5,3,2,1.2 --inside no --time no"`, and `--script nebula-film --args "--quality ultra --nebula veil --from 6 --to 0.9 --frames 120 --fps 24 --size 3840x2160"`. Then delete this file and the branch `claude/deep-space-9j-veil-old`.
