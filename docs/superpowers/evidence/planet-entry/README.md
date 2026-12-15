# Evidence: the way into a planet's air, drawn as volumes

What was shot and counted for [the decision](../../../decisions/2026-12-15-the-entry-is-drawn-as-volumes.md), 2026-12-15, on the dev server (`npx vite --port 5173`) in this container's Chromium drawing in software (SwiftShader). Every frame is late in software, so the dive was shot on a paused clock, a sixtieth of a second a frame (`scripts/entry-volume-shots.mjs`), not timed; a real chip's frame time is still to take ([what is left](../../left/universe-flight/entry-volumes-whats-left.md)).

## The sheet

`sheet.jpg`, made by `scripts/entry-volume-sheet.mjs` from the shots: the reference (the home hangar the owner held up, `../home-landing-bays/14-the-hangar-lit.jpg` and `../materials/hangar-desktop.jpg`), then the entry as it was on `main`, then the new, each a group of its own and never side by side. Each picture is labelled with its moment, its level and frame, its lens on a 24 mm-high frame and the camera's pitch against the ground's level.

- The dive: the RV flown into `E:1,0:211:1` (burn 1, deck 0.70, its air's glow `#ff8a3c`, its cover `#f2f4f6`), put just off its air at 5.5 and taken (`--body E:1,0:211:1`), the page's clock pinned to 2026-12-15 08:50 UTC (`--time`) so the spot is in daylight for both runs; the page's glass hidden.
- The moments: the burn (0.7 s), its peak (1.1 s), the deck met (1.6 s), the cloud (1.75 s) and the white-out (2.0 s). The camera is the dive's chase: a 39 mm lens, pitched 47° down at the burn to 23° at the white-out.

```
OUT=<dir> node scripts/entry-volume-shots.mjs --time 2026-12-15T08:50:00Z --quality low --size 1280x720 --tag after --body E:1,0:211:1 --at burn:0.7,peak:1.1,deck:1.6,cloud:1.75,white:2.0
BASE=<main's server> … --tag before   # the same against a checkout of main
node scripts/entry-volume-sheet.mjs <dir> docs/superpowers/evidence/planet-entry/sheet.jpg
```

## Counted

| moment (Low, 1280 × 720) | draws, before | draws, after | the show's, after | triangles, before | triangles, after |
| --- | --- | --- | --- | --- | --- |
| burn (0.70 s) | 48 | 71 | 14 | 535,141 | 1,214,417 |
| peak (1.10 s) | 45 | 68 | 14 | 533,719 | 1,212,997 |
| deck (1.62 s) | 48 | 70 | 16 | 533,763 | 1,214,445 |
| cloud (1.78 s) | 49 | 70 | 16 | 533,759 | 1,214,439 |
| white (2.00 s) | 47 | 55 | 2 | 524,573 | 550,063 |

The show's own draws are the shell's two a hull part (the RV's seven largest: its layers, one instanced draw, and the skin) and the cloud's two passes. The triangles are the cost to watch: the shell draws the hull's own triangles once a layer and once for the skin, so a burning ship is drawn four times over (about 680,000 more for the RV at Low). Whether that is over a frame's budget wants a real chip ([what is left](../../left/universe-flight/entry-volumes-whats-left.md)).

## Fixed by looking

- The shell's first gain washed the whole hull white through the bloom: a probe that hid the skin and then the shell showed the shell's layers made all of it. The gain is now a third, the side-on path capped, the faces the flow runs past a dim orange, the flicker drawn out along the flow.
- The murk was an even medium that went opaque with distance, a white wall where the veils it replaced let the planet through: it now takes its share within twelve ship lengths, billowing, and only a trace of it veils the ship. The deck thinned, so the ground shows between its billows until the hold closes them.
- Shot after noon, the dive came down on the night side and the cloud was still lit; the shadow added for it then darkened a daylit cloud, which showed the march's turn from the world's frame into the planet's was wrong. The cloud is lit by the scene's key light now, shadowed past the terminator, and marched in the planet's own frame.

## Not shot

Ultra and High: in software GL their maps outgrow this machine's 15 GB, and Chromium's renderer was killed loading the map three times. Every level draws the same shaders; Ultra marches 56 steps past the ship where Low marches 20.
