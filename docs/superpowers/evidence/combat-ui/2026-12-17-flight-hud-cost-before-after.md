# The flight HUD’s cost, before and after #3332

17 December 2026. The flight screen’s first piece of the combat UI lane (`claude/combat-ui-flight-cost`, #3332): the HUD stops costing what it need not, and no pixel moves. Measured in this container, in software GL, so the counts hold and the milliseconds are this machine’s processor’s, not a frame time.

## The bench

The map’s dogfight, an X-wing at the far rim with four hunters on it and its guns firing, at Low and 1920 × 1080, 120 frames in each of four ways in blocks of 30, with a 30-frame trace:

```
node scripts/combat-ui-cost.mjs --scenes dogfight-4 --frames 120 --block 30 --trace 30 --size 1920x1080
```

“Before” ran from a frozen worktree of the branch’s base (`4d7680e28`: `main` at `03914e339` with #3306 and #3305 merged); “after”, from the branch with all four fixes. The fight is not the same twice: the after run had a crew’s line come in and a hit’s arc up, the before run had neither.

| a frame | before | after | what it says |
| --- | --- | --- | --- |
| the radar’s font set | 0.387 | **0** | the font is set once, and again only after a resize |
| forced style passes (the trace) | 0.133, all at the font’s setter | 0.2, at `fillText` (5) and one `getComputedStyle` as the look changed | see below |
| React commits | 0 | 0.027 | the after run’s crew line: `Comms` and its face, nothing else |
| DOM writes, median and worst | 0 and 11 | 2 and 18 | a busier fight (a hit’s arc, the lamps out) |
| writes that change nothing | 0.045 | 0.061 | |
| the HUD’s layers, and their memory | 3, 1.03 MB | 6, 0.86 MB | one sample a block, the worst kept; after, four a trivial 3D transform (marks that were on keep their `translate3d`), one `will-change` (a mark on) |

**What was found and is not the map’s.** The bench’s first table (#3001, 7798525322) named `UniverseMap` and the gunner’s HUD in every commit of a fight. A probe that reads a commit as React’s devtools do (below a fiber whose `child` is its alternate’s, nothing rendered) shows otherwise. On a crew’s line only `Comms`, `Face`, `LukeFace` and `Mouth` render, plus one `FlightMenu` commit once a fight starts. The bench’s naming kept every fiber whose flags carried `PerformedWork`, and a subtree React skips keeps the flags of its last render (7799709239; the manager’s ruling, 7799858325).

**What is left for the third piece.** Setting the font once removes the forced pass from the setter, but Chrome brings the style up to date before it draws text on a canvas in the page, so the radar’s range, drawn with `fillText`, still forces the pass when the HUD has been written that frame. Taking it out means drawing the number off the page and copying it in, which can move its anti-aliasing by a step: a pixel change, so it is left to the third piece, where the plot replaces the radar.

## No pixel moved

`node scripts/flight-hud-style-check.mjs --write` before, `--against` after, every state of the overlay and the cluster at three sizes, with and without reduced motion, both sheet orders: 8,448 differences, every one `will-change: transform -> (default)` on a mark that is not on (`data-on` absent). No drawn property changed.

The sight’s shots before and after (`LEVELS=low SIZES=1920x1080 node scripts/flight-sight-shots.mjs`, every one of its 16 states, from behind and from the seat). What the overlay said at each picture (`flight-sight-shots.json`: the marks on and their attributes, the tag, the lamps, the words) is the same in all 16 but the pick’s range in three, where the live scene held the TIE at another distance (716 against 1016, 70.3 against 110.3). The pixels differ by 0.00 to 0.52% from behind and 2.9 to 7.9% from the seat. Laid side by side with their difference, the worst (the seat, firing) differs in the 3D alone: the cockpit’s frame a hair apart, and its own screen counting another number (9510 against 3420). The HUD’s strip, its tags and the sight read the same.
