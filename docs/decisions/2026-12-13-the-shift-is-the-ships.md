# The HUD’s shift to a new skin is the ship’s own motion, not a rain of code, and a jump hides it

## Context

The owner asked three times on 2026-12-13:

1. “Get rid of the matrix shift when we switch GUI made it more based on the theme of the vehicle and improve the performance.”
2. Seeing a first pass of plain sweeps and rings: “make the themed switch better and more like their theme not just basic but also perfrmant not laggy at all.”
3. Seeing a second pass, a scene drawn for each ship (a CSS portal with SVG spirals, a targeting computer, lightspeed streaks, the lab’s tiles in a haze): “dont make custom portal look at the shared portal and theme and stuff same for the other ships. It looks so bad right now.” And: “these effects if its like we’re jumping to the world can be done in the background of the tunnel and portal animation so when we arrive the gui has changed.”

The shift came from [the universe wears a character](2026-12-07-the-universe-wears-a-character.md) and was made gentler in [the shift is a dissolve](2026-12-07-the-shift-is-a-dissolve.md). It had three parts, and each one cost something:

- **A rain of code.** About 36 columns of glyphs at 1280 px (one every 36 px), each a run of 10 to 25 characters with a glowing head. They were blended (`mix-blend-mode: screen`) over the canvas and masked top and bottom.
- **A blur on every part as it faded.** `filter: opacity() blur(3px) brightness()` on the twelve parts in `PARTS`, the nav map among them, redrawn every frame of the fade.
- **A half-second colour ease on every element under those parts.** A rule set it on each element and its `::before` and `::after` for the whole shift, so the swap repainted the whole HUD for half a second.

These were measured on the shift’s effect alone, on a page of twelve HUD-sized panels with no 3D, five shifts each in headless Chromium in software GL. The old effect drew 35 to 39 frames a second. The renderer spent 280 ms on style, 12 ms on layout and 17 ms on paint. In the real app (`node scripts/hud-shift-check.mjs`’s flight into Hogwarts’ region and out, four shifts) the shift spent 87 ms of style, 17 ms of layout and 13 ms of paint each.

## Decision

**Nothing is drawn for the shift that the site didn’t have.** The rain, the blur and the colour ease are gone, and so are the drawn scenes of the second pass.

**The HUD’s parts play the ship’s own dress.** Each ship’s flight menu already opens in its own way (`universe/menu/dresses.css`, “how each opens”). The shift plays that opening on the HUD’s parts as they come back up in the new skin, and runs it backwards as they go down (`universe/shiftMotion.js`, tested against the dress’s own keyframes):

- **The cruiser** (`fm-portal`). The parts go down into the portal’s green light (`hue-rotate(40deg) brightness(1.6)`) and come back out of it.
- **The X-wing** (`fm-flicker`, `fm-scan`). Artoo’s readout cuts out in a flicker and flickers back on, bright, settling.
- **The Falcon** (`fm-plates`). Each piece of the HUD drops away and slides back up into its place, 70 px up, 5 px past and home, 60 ms after the one before.
- **The RV** (`fm-flip`). Each piece turns over like the lab’s element tiles, the old face away and the new one in, 70 ms apart.
- **No ship.** The house glass dissolves, as before.

Only the HUD’s pieces move (`hudSkin.js`’s `MOVES`). What covers the view only fades: the labels pinned to the places across it, the nav map over it and the kit’s frame.

**The cruiser opens Rick’s portal, the shared one** (`universe/shift.css`). It is the transparent bake every CSS portal on the site uses (`lib/three/rick-portal.webp`, [Drawing a Rick portal](../architecture/rick-portal.md#drawing-a-rick-portal)):

- It swirls open as the HUD goes down, as the site’s CSS portal opens (`rickmorty.css`’s `rm-open`).
- It turns at the loading swirl’s pace (`rm-spin`).
- It closes to a point as the HUD comes back, as a page’s portal jump closes over the new page (`jumps/timing.js`’s `portalAt`).

**Under a jump there is no shift.** App’s `Lightspeed` plays every jump. It now says through `hyperspace3d/timeline.js`’s `setJumpCover` whether one is:

- **coming**, from the moment it is asked for;
- **hiding the page**, from its flash to the start of its way out;
- **neither.**

A skin asked for under the jump’s dark goes straight on. One asked for while a jump is coming waits for that dark, so it goes on unseen whichever comes first. That happens with the jump to lightspeed, Rick’s portal and the Blue Sky alike, and you arrive with the HUD already in the world’s skin.

The motion belongs to the ship flown when the shift starts, and the world you fly into still dresses the HUD that comes back. The timing, the order (down, the swap once faint, back up), `shiftFor` and reduced motion all stay as the dissolve decided.

**It costs the page almost nothing:**

- The parts change only `filter` (opacity, and the dress’s light), `translate` and `rotate`, which the compositor runs. A piece’s lift is added to its own `translate`, so a centred prompt stays centred.
- The portal is one picture, drawn once at its largest and only moved and faded. It is never scaled past 1, because the browser draws a layer at the largest scale it will be shown at.
- There is no blur, blend, layout or colour ease under the HUD. The new skin goes on while the parts are faint, so there is nothing to see change.

## Consequences

- `node scripts/hud-shift-check.mjs` passes, with the skin put on at 0.05 and one shift for each region.
- A jump into a world’s region (the map’s `travel(id, 'hyper')`) changes the skin while the jump hides the page, and plays no shift. This holds for the Falcon to the music room, the cruiser and the RV to Hogwarts.
- A new ship’s dress needs its opening in `dresses.css` and the same in `MOTIONS`. `shiftMotion.test.js` fails until both are there, and fails on a shift whose numbers drift from its dress’s. It also fails on:
  - a part moved by anything but `filter`, `translate` and `rotate`;
  - a portal keyframe with anything but `transform` and `opacity`, or one that reads a property;
  - a scale past 1;
  - anything drawn in `shift.css` (a gradient, a picture of its own, an SVG).
- If the shared portal’s face changes (`node scripts/bake-rick-portal.mjs`), the shift’s changes with it.

## Revisit when

- The owner wants the motion to be the world’s you enter rather than the ship’s.
- A supported tablet drops a frame in a shift. The portal goes smaller first.
