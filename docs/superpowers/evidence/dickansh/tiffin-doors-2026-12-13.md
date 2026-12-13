# Dickansh’s world: the Tiffin House’s doors come to their stops

The owner, after [round two](tiffin-outside-2-2026-12-13.md): fix the door flicker. Round two had left the front doors’ meeting stiles flipping 0.05 to 1.2 % of the frame on `low` from run to run of the same code. Software GL (SwiftShader) in the container: pictures and counts, not frame times.

## How it was measured

```
node scripts/dickansh-tiffin-look.mjs --tiers low --size 1920x1080 --spots doors --swing --shots <dir> --out <file>
```

`--swing` is new: from the step, with the doors let shut, you walk up to them out of your own eyes and the frame is drawn every 1/30 s for 1.6 s with the loop’s own frames stopped (`manual`), giving the flips in each 0.4 s and when the leaves last moved. “Before” is `main` at `4c5f415f`, served from a worktree of its own with the same script; “after” the branch. The probes below were a copy of the look script, not kept.

## What it was

- **Not the doors at rest.** With the leaves let settle (240 frames), the flips at the doors were 0.054 %, and with the doors’ frames hidden 0.113 %: what remains is the hall’s fans’ blades and a guest’s hands (the maps), and nothing on the stiles. The party’s lights put out, the fans hidden and the people hidden had each moved a probe by about 0.01 %.
- **The doors still swinging when the measure looked.** The leaves’ instance matrices changed on every frame of a reading: the ease (`follow` at 7 a second opening) had no end but a snap at 1/10,000 of its swing, so it ran on for 1.33 s; in software GL each slow frame is at most 50 ms of the world’s time, so after the measure moved you to the doors their leaves were still on their way, by how far depending on how many frames the run happened to draw first. That was the 0.05 to 1.2 %.

## What changed

`tiffin/doorway.js` `settle`: a leaf eases toward its stop as before but never slower than `STOP_SPEED`, 0.4 of its swing a second (about 36°), so it meets its stop in a set time and stands still there: open in 0.55 s, shut in 0.96 s, from the time left to the stop (`untilShut`) cut by each frame and turned back into a gap, so frames of any length land alike. Proved in `proofs/Proofs/DoorStop.lean` (the two undo each other, two steps are one, past `untilShut` it is at its stop exactly, above its tail it is the old ease); tested in `doorway.test.js` first.

## The numbers

| `low`, 1920 × 1080 | `main` | the branch |
| --- | --- | --- |
| the leaves last moved | 1.33 s | 0.57 s |
| flips, 0 to 0.4 s of the swing | 16.425 % | 16.433 % |
| 0.4 to 0.8 s | 1.241 % | 1.274 % |
| 0.8 to 1.2 s | 0.085 % | 0.080 % |
| 1.2 to 1.6 s | 0.067 % | 0.067 % |
| at the doors, as the spots measure it | 0.450 % (the stiles, top to bottom) | 0.064 % (the fans and a guest’s hands; the stiles clear) |

The first 0.8 s is the swing itself, the leaves sweeping across the frame, alike before and after. From 0.8 s both are at the hall’s baseline: the old ease’s last half second, under a pixel a frame, flipped nothing more than it. The doors at rest never flickered; what read as their flicker was their swing caught by a slow measure. They now stop sooner and stop dead, and the spots’ reading at the doors no longer depends on the run.

## Left

- Read on a real chip and a supported tablet: whether the stop at 36° a second reads as a door meeting its stop (it’s the last 5° opening and the last 11° shutting).
- The hall’s fans’ blades still flip at a 30 frames a second measure (`props.js` `FAN_SPIN`), as [round one](tiffin-outside-2026-12-13.md) found: at 60 frames a second they move half as far.
