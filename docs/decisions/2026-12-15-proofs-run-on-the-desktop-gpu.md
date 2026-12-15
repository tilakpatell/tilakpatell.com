# A picture or a frame time that must be real is proved on the owner's desktop GPU, by a named proof any lane can start

## Context

About twenty sessions are making the site photoreal at 4K, and every one of them draws in software GL in a cloud container with no GPU: their frame times are relative and their Ultra pictures are SwiftShader's. The owner ruled (2026-12-15) that Ultra means a 4K picture with really good textures and that performance is the one budget he cares about, and of his desktop (an RTX 5090 behind the `[self-hosted, gpu]` runner that already serves gen3d, voices, motion, bf2017 and the nightly): "so use it". The runner answered the doctor at once on 2026-12-15, with Edge and not Chrome, and with about 30 of the card's 32 GB held by the local model server.

## Decision

One workflow, `desktop-proof.yml`, started by `node scripts/desktop/proof.mjs`, runs a named proof (`sheet`, `frames`, or an allow-listed lane `script`) on any ref of this repository in Edge on the chip (ANGLE on Direct3D 11, WebGPU on), records the GPU, driver, renderer strings, browser and memory, and fails a run whose renderer is software. The allow-list and the input checks are `main`'s (`scripts/desktop/proof-plan.mjs`); the subject is the ref; the evidence pull request is made on GitHub's runner, not the desktop. Proofs are serialised by the runner's single slot, not by one concurrency group: a GitHub concurrency group keeps one waiting run and cancels the others, which would drop a lane's request when three arrive, so the group only folds a lane's repeat of the same proof into its latest.

## Consequences

- Every lane gets real Ultra-at-4K pictures and real frame times without the owner doing anything, while the desktop is awake.
- A proof shares the GPU with the model server: it waits for 1 GB free, not more (it would never start otherwise), and a result started under 4 GB free says so, since Windows may page textures and read frame times high.
- A lane's script that hard-codes SwiftShader is moved onto the chip by a launch hook (`proof-hook.mjs`) rather than edited; its renderer is still checked.
- Anyone who can push a branch can run that branch's code on the owner's desktop through `script`. That is the trust the gen3d and bf2017 jobs already give a collaborator; forks are kept out (no pull request refs).

## Revisit when

The model server gives back its memory (raise the VRAM wait), the desktop gains Chrome with headless WebGPU (the doctor's WebGPU line turns green), or a second GPU runner appears (then a concurrency group per runner).
