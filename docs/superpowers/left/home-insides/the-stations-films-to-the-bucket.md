# The stations’ films to the bucket

A film of a landing or a launch at 3840 by 2,160 is tens of megabytes, and a binary over 1 MB under `docs/` goes to the bucket, never to git (`docs/health/RULES.md`, “Evidence is pictures on the bucket”). The session that made Home’s films (2026-12-15) had no bucket keys bound (`ACCESSKEY`, `SECRETKEY`: neither name was set), so the films were made, checked with ffprobe and described in [the evidence](../../evidence/home-stations/2026-12-15-home-at-4k.md) with their measures, and are not in the repository or the bucket.

Left: in a session with the keys, run `node scripts/home-stations-shots.mjs --tag after --station <id> --quality low --views "" --third --film --launch --out lab/<id>-films` (about an hour a station in software), publish the two `.mp4` files with `scripts/assets-publish.mjs --files` and link them from the station’s evidence file.
