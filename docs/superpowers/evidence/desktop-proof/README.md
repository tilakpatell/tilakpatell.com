# The desktop proof's first runs on the RTX 5090 (2026-12-15)

The first proofs of `scripts/desktop/proof-run.mjs` on the owner's desktop, from `.github/workflows/desktop-proof.yml` on `claude/desktop-proof`. How it works: `scripts/desktop/README.md`, "Proofs on the desktop's GPU". Why: [the decision](../../../decisions/2026-12-15-proofs-run-on-the-desktop-gpu.md).

## What the machine was

- **GPU:** NVIDIA GeForce RTX 5090, driver 621.01, 32,607 MB of VRAM.
- **Renderer:** `ANGLE (NVIDIA, NVIDIA GeForce RTX 5090 (0x00002B85) Direct3D11 vs_5_0 ps_5_0, D3D11)`. WebGPU's adapter: `nvidia blackwell`.
- **Browser:** Edge 159.0.4402.55, headless.
- **Memory:** the local model server held 30.5 to 31.1 GB of the card's VRAM throughout. The proof started with 1.5 to 2.1 GB free. The host had 191 to 193 of its 194 GB in use at the peak.

## The runs

| run | proof | result |
| --- | --- | --- |
| [49582345616](https://github.com/tilakpatell/tilakpatell.com/actions/runs/49582345616) | sheet, `/universe` and `/galaxy/hoth/surface`, Ultra and Low, 3,840 × 2,160 | Drew on the chip. All four rows drew at 3,840 × 2,160 in 3.8 min, build included, adding +1.0 GB of VRAM. Hoth's rows showed the universe map, and that version of the proof did not notice. Each row now records where it landed. |
| [49586802157](https://github.com/tilakpatell/tilakpatell.com/actions/runs/49586802157) ([result](2026-12-15-sheet.json)) | the same | `/universe` passed at Ultra and Low ([Ultra](universe.ultra.webp), [Low](universe.low.webp)). Hoth failed with "landed on /": it is an engine world now (`surfaceTo`, `src/components/galaxy/gameLevels.js`), so its surface route leaves the site, and the landing check catches it. |
| [49586807232](https://github.com/tilakpatell/tilakpatell.com/actions/runs/49586807232) ([result](2026-12-15-frames.json)) | frames, the same routes, all four levels, 10 s each | The table below. |

## Frame times at 4K with the model loaded: not a performance measurement

`/universe` at 3,840 × 2,160, with vsync and the frame cap off:

| level | median ms | p95 | p99 | worst | over 16.7 ms | fps |
| --- | --: | --: | --: | --: | --: | --: |
| ultra | 7.8 | 1,981.9 | 2,671.7 | 2,671.7 | 12 of 66 | 6.2 |
| high | 7.5 | 1,022.3 | 2,160.1 | 2,160.1 | 21 of 99 | 8.3 |
| mid | 7.3 | 615.3 | 1,041.1 | 1,288 | 30 of 138 | 13.4 |
| low | 7.7 | 402.7 | 808.1 | 932.7 | 39 of 216 | 19.9 |

With about 2 GB of VRAM free, the browser held only 1.4 GB of dedicated memory and **7.2 to 8.1 GB of shared memory**, Windows' spill into the host's RAM. A typical frame costs the chip 7 to 8 ms at every level. The frames that touch spilled textures take 0.3 to 2.7 s. So with the model loaded, the 5090 gives real pictures but not real frame times. Freeing the card is the owner's choice: fewer GPU layers for the model, or the model unloaded while a proof runs. No GL context was lost in any run.
