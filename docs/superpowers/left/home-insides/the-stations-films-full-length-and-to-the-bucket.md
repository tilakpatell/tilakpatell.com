# The stations’ films, full length, and to the bucket

The recorder is on `main` and proven ([the evidence](../../evidence/home-stations/2026-12-15-home-at-4k.md)): `scripts/home-stations-shots.mjs --film --launch` steps the page’s clock a fixed 1/fps a frame, checks every frame is 3840 by 2,160, encodes H.264 in BT.709 and reads the film back with ffprobe. What was made of Home on 2026-12-15 is two short proofs at Low, 12 frames a second, 30 frames each: on the cloud machine a 4K frame of the dock takes about 40 s in software, so a ten-second landing at 30 frames a second is some four hours.

Left, for each station as it lands, on a machine with a graphics chip (the proof job on the owner’s runner, issue 2686’s `claude/desktop-proof` lane, once it is on `main`):

- `node scripts/home-stations-shots.mjs --tag after --station <id> --quality ultra --views "" --third --film --launch` (30 frames a second, 450 frames of each at most), and a walk through the rooms, which the script does not film yet: `film()` takes any `going()`, so a walk is `dock.put` along a list of places a step at a time.
- The files are over 1 MB: to the bucket with `scripts/assets-publish.mjs --files`, linked from the station’s evidence file, never committed (`docs/health/RULES.md`, “Evidence is pictures on the bucket”). The session that made the proofs had no bucket keys bound (`ACCESSKEY`, `SECRETKEY`: neither name was set), so its two files are in no bucket and not in the repository.
