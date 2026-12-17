# Hand-off: the desktop lanes

On 17 December 2026 (UTC) the owner moved the running of the site's work to his desktop, the PC with the RTX 5090, because the first account was near its usage limit. Work that needs the graphics card, Houdini or Blender runs there as local sessions; the rest stays in the cloud. This page is how those lanes are set up, so another account can pick them up. What each lane is doing today is on the coordination issue ([#3001](https://github.com/tilakpatell/tilakpatell.com/issues/3001)), in its `CLAIM` and `STATE` comments, and is not repeated here: the opening claim is comment 7790684851.

## The designs

- `docs/SESSION.md`: the steps every session follows, and how keys are loaded.
- `docs/decisions/2026-12-15-proofs-run-on-the-desktop-gpu.md` and `docs/decisions/2026-12-15-the-desktop-has-a-worker.md`: the desktop's runner, its proofs and its worker. The worker needs the local model server, which is off since 17 December (below).
- `docs/decisions/2026-10-08-fingers-on-the-meshy-skeleton.md`: why a person keeps the site's 24-bone skeleton, which binds the rigging lane.
- `docs/superpowers/evidence/characters/README.md`: the character census the rigging lane starts from.

### The lanes

| lane | branch | takes |
| --- | --- | --- |
| Tatooine | `claude/houdini-terrain-desktop-b741c4` | Houdini's land, and its side of the site since the first lead's hand-over (comment 7791616312) |
| space | `claude/houdini-space-desktop-c548c1` | the nebulae; continues #3270 and #3271 |
| ships and effects | `claude/ships-vfx-houdini-486abf` | the ships and their moving parts, lightspeed, the portal jumps |
| rigging and characters | `claude/skintokens-rigging-414f82` | the cast's weights, clips and surface detail, the playable ones first |
| Tatooine's assets | `claude/tatooine-assets` | finishing #3221 |
| merge captain | `merge-captain-desktop` | landing what is green |

### The machine

- **Graphics card**: 32 GB, shared by every lane and by the owner's games. Read `nvidia-smi` before a run. Long solves, renders and batches wait while a game is open; a lane that takes the card for long says so on the issue.
- **Houdini** 22.0.508 with an Education licence; `hython` starts and holds a licence.
- **The local model server** was turned off on the owner's word on 17 December. Nobody starts it without his word, and jobs that need it are not queued meanwhile.
- **Disks**: large files go on C: or to the bucket. D: had about 12 GB left on 17 December.
- **The bucket** is `tilak-assets`, read at `https://assets.tilakpatell.com` through `scripts/lib/bucket.mjs`. Its two keys are in the main checkout's ignored `.env.local`; a command loads those two names and no others. New work goes under a new prefix, and nothing there is overwritten or deleted.

## Landed

- #3274, Houdini's Tatooine scripts and its 24 km region, was the first pull request the desktop's merge captain landed.

## Left

- Each lane's own pull request. On 17 December at 01:25 UTC none of the four building lanes had pushed its branch; each was asked to push, open a draft and keep pushing at least every 30 minutes. `git ls-remote --heads origin` says whether it did.
- The first upload to the bucket from this machine: listing it works, writing had not been tried when this was written.
- The saber moves of the playable Force users wait on a research note the owner has not yet released. The rigging lane does not start them before then.

## Checks

- `gh pr list --state open` and the lanes' `STATE` comments: what each lane holds.
- `nvidia-smi`: whether the card has room.
- An address under `https://assets.tilakpatell.com` answers 200 before it is written into the site.

## The owner’s rules

All from the night of 16 to 17 December 2026 (UTC).

- "Focus on the tattoinne stuff and space sessions first".
- "make sure everyone tgalks on github and coordinates in case we swtich accounts and they make pr and commit reguarly. Assets if they are large go on cloudflare r2".
- "make sure all of them take pictures of their work as wellas they do it so i know what they are working on".
- On characters: "espeically do first our playable characters", and "Make sure they are photorealistic and rigging is perfect".
- On the look: "Like photorealistic cartoon style if that makes sense", "For Rick and Morty photorealistic cartoon for the others it's like real life style". Rick and Morty keep their cartoon shapes and colours and take real materials.
- On textures: "Make sure that all texture and stuff are 4k at least and are perfect quality with details and have proper details noise etc depending on what it is". The lanes take this as the size of the masters; the quality tiers still load smaller cuts on weaker devices, and a smaller map stretched to 4K does not count.
- On the rigging tool ([SkinTokens](https://github.com/VAST-AI-Research/SkinTokens)): "making sure all of our models and assets from cloduflare and from meshy all have rigs to work propoerly".
- On the local model server: "offload qwen that sould have already happened".
