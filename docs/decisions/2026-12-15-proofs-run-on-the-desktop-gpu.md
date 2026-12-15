# A picture or a frame time that must be real is proved on the owner's desktop GPU, by one script its worker calls

## Context

About twenty sessions are making the site photoreal at 4K, and every one of them draws in software GL in a cloud container with no GPU. Their frame times are relative, and their Ultra pictures are SwiftShader's. On 2026-12-15 the owner ruled that Ultra means a 4K picture with really good textures, and that performance is the one budget he cares about. Of his desktop, an RTX 5090 behind the `[self-hosted, gpu]` runner, he said "so use it", then "yes move all picture taking to the 5090 if needed", and then "make qwen get the pictures": the desktop's local-model worker is what lanes ask for pictures. He keeps that model loaded as he runs it.

The runner answered the doctor at once that day. It drives Edge, not Chrome, and about 30 of the card's 32 GB were held by the model server. The first proof was a sheet of `/universe` and Hoth at Ultra and Low, 3,840 × 2,160 (run 49582345616). It drew on the chip, `ANGLE (NVIDIA, NVIDIA GeForce RTX 5090 … Direct3D11)`, with WebGPU's adapter `nvidia blackwell`, at 1.5 GB free. It took 3.8 minutes, build included, and added about 1 GB of VRAM at its peak.

## Decision

One script on the desktop, `scripts/desktop/proof-run.mjs`, given a ref and a named proof (`sheet`, `frames` or `script`), does the whole job:

- checks the ref out in a checkout of its own and installs it;
- serves it, and draws it in Edge on the chip;
- checks the mechanical things: the renderer is the GPU, no GL context was lost, no picture is blank, every page landed where it was sent;
- records the GPU, driver, browser and memory;
- writes `result.json` with the pictures beside it.

The desktop's worker calls it. `desktop-proof.yml` and `node scripts/desktop/proof.mjs` are the thin way to start it by hand from anywhere.

A `script` proof runs any `scripts/<name>.mjs` on the ref, not a fixed list. The repository is the owner's, and only he and his collaborators can push a branch or start a workflow in it. That is the trust gen3d and bf2017 already give them, and a fixed list would need a pull request of this lane's for every new shot script of twenty lanes. What is held is the shape of the call:

- a name, not a path;
- arguments from a narrow alphabet, spawned without a shell;
- only listed settings in the environment, and no token or key;
- 40 minutes;
- no pull request refs, so no fork's code;
- main's own tools.

Proofs are serialised by the runner's single slot, not by one concurrency group. GitHub keeps only one waiting run per group and cancels the rest, which would drop lanes' requests.

## Consequences

- Every lane gets real Ultra-at-4K pictures without the owner doing anything, while the desktop is awake.
- A proof shares the card with the model server and never touches it. It waits for 1 GB free, not more, because it would never start otherwise.
- A start under 8 GB free is stamped "not a performance measurement": the picture is the chip's, but a frame time may include Windows paging textures into shared memory. Each result also gives the dedicated and shared memory of the card and of the proof's own browser, so the spill can be seen.
- A lane's script that hard-codes SwiftShader is moved onto the chip by a launch hook (`proof-hook.mjs`) rather than edited, and its renderer and lost contexts are still checked.
- Anyone who can push a branch can run that branch's scripts on the owner's desktop.

## Revisit when

- The model server gives back its memory, or the owner agrees a way to share the card; then frame times become measurements.
- The desktop gains Chrome with headless WebGPU.
- A second GPU runner appears; then one concurrency group per runner.
- Someone outside the collaborators can start workflows; then the fixed list comes back.
