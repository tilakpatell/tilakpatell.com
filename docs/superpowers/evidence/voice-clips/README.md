# The made voice lines, listened to by numbers

Every line `scripts/voices/generate.py` made into `public/audio/voiced/` (4,927 on `main`, 16 December 2026), measured by `scripts/voices/audit.mjs`, cleaned where it could be by `scripts/voices/clean.mjs`, the rest put on `scripts/voices/remake.json` for the desktop’s `voices` job to make again. After the owner’s words that day: “Same with the voice lines as some of them sound bad and happen too often etc”. How often they play is the cadence’s (`src/lib/npc/cadence.js`).

```
npm run voices:lines
node scripts/voices/audit.mjs --json audit.json
node scripts/voices/clean.mjs --audit audit.json
```

## What the audit found

Median speech level −16.1 dBFS (5th to 95th percentile −19.3 to −14.5); peaks at about −2 dBFS throughout (`generate.py`’s loudnorm). 964 lines have a problem:

| problem | lines | what it means |
| --- | --- | --- |
| noise | 765 | the pauses louder than −40 dBFS (the worst tenth; half the lines are under −49) |
| cut-start | 166 | full-strength sound in the first 20 ms: the first sound cut, and a click |
| cut-end | 61 | the same at the end |
| quiet | 29 | speech over 6 dB under the median |
| slow-start, long-tail | 4 | over 0.6 s before the speech, over 1 s after |
| rushed | 2 | too short for its words |

None clips, none is loud, and no take rambles (`dragged`). By speaker, most first (lines; with a problem; with noise):

| speaker | lines | with a problem | noise |
| --- | --- | --- | --- |
| han | 483 | 208 | 198 |
| luke | 460 | 158 | 149 |
| walt | 419 | 73 | 52 |
| jesse | 406 | 47 | 27 |
| gandalf | 68 | 34 | 29 |
| stormtrooper | 62 | 27 | 12 |
| morty | 425 | 24 | 12 |
| vader | 42 | 22 | 22 |
| legolas | 27 | 19 | 12 |
| ship | 29 | 16 | 12 |
| butterbur | 24 | 13 | 13 |
| shagrat | 17 | 12 | 10 |
| rick | 530 | 11 | 8 |
| meeseeks | 19 | 10 | 4 |
| wedge | 15 | 10 | 10 |

## What was done

- **The cause of the cut starts.** `generate.py` kept 0.05 s before a take’s speech, which takes the first sound off a soft start (an f, an h, a breath), and faded neither end. It keeps 0.12 s before and 0.25 s after now, and fades both ends (tested in `test_generate.py`).
- **Cleaned, 251 lines.** Level brought toward the median (no further than 3 dB into the limiter: a quiet line with loud peaks is pressed, not squashed), a slow start or a long tail trimmed to a breath, a cut edge faded so it no longer clicks, each at its own rate. Measured again: quiet 29 → 8, slow starts and long tails 4 → 0; the cut edges still measure as cut (a fade stops the click; the sound is gone).
- **To be made again, 234 lines** (`scripts/voices/remake.json`): every cut start or end, and every line still over 3 dB short after its gain. `generate.py` makes each again with new takes on the next `voices` run and takes it off the list. Until then the cleaned line plays.
- **Noise is listed, not touched.** A denoiser (`afftdn`, 12 dB at each line’s own floor) moved the pauses by 2.1 dB in the median over 765 lines (a tenth by 4 dB or more), so what the measure hears there is mostly breath and the room’s tail, cloned with the voice from its reference: Han (198 of 483) and Luke (149 of 460) carry most of it. A new take from the same reference clones it again; the fix is a cleaner reference (`grab.py`), judged by ear. Nobody listened here.
- **Dropped:** none yet. A line with no good take after its remake is dropped by the next session (its id out of the manifest; its words then play as blips).

## Before and after

Each line before is `public/audio/voiced/<who>/<id>.mp3` at `c034789ac` (`git show c034789ac:public/audio/voiced/boromir/56b4a3dc.mp3 > before.mp3`), and after is the same path once this lands:

- `boromir/56b4a3dc` (“They have a cave troll.”): quiet, −24.5 → −22.3 dBFS with its peaks at −1.8; on the remake list for the rest.
- `peter/d8b1d0f9` (“Ned is never going to let me hear the end of this.”): 1.24 s of tail trimmed (2.25 → 1.26 s), −22.7 → −20.4 dBFS.
- `ackbar/105a0596` (“All craft, engage. …”): starts mid-sound; the click faded, the line on the remake list.

What the numbers cannot tell: a synthetic tone, a wrong voice for a character, a mispronounced word. The voices’ judge scores those as each take is chosen (Whisper for the words, a voiceprint for the likeness, UTMOS for how natural), and a line whose best take failed is in the desktop’s `cache/takes/report.md`, not in the repository.
