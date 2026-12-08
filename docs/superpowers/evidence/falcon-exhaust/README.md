# The Falcon’s exhaust, before and after

2026-12-08, `claude/magical-davinci-eib2q3`. The owner: “The exhaust flame for millenium falcon ship sucks really bad improve it. The others are much better but if you can make the animations and the flame better.”

`before-after.jpg` is the Falcon’s band on `main` at `6fd09f9b` (left) and on this branch (right), from the map’s chase seat at cruise (`flight.js`’s `CHASE`), close, from the side and from a quarter behind, at full throttle and boosting, under the map’s bloom. Each shot runs the flames’ clock on 1.5 s, so they have reached their throttle.

## What was wrong

- **A comb, not a flame.** Each of the band’s thirteen sections was a flat sheet with streaks along it, filling on its own: side by side they made a regular comb of bright lines, and boosting, a fan of hair-like streaks.
- **A white ball from the side.** Seen along the band, a look goes through all thirteen sections, and each added its full light: the root burned into a ball of bloom.
- **No life in it.** The sheet had none of the plume’s growth and death that the other ships’ flames have (`engines.js`’s `surge`): no front pushed out as the boost lights, no root lifting as it is let go, and it flickered section by section.

## What changed

All in `src/components/universe/engines.js`’s flame shader (`sheet`), and `falconBand`:

- Each section is a raised cosine across, as wide as two of them are apart, so the thirteen add up to one even light; the gas’s lumps are read across the whole band, so the light wanders without a seam.
- Each section burns as its share of the whole band’s light along the look (the band’s smooth light through the sheet, past the section’s own room, at most the band’s width across), so the band fills as one and seen edge on is a line, not a ball.
- The sheet is soft up and down, thickening as it mixes; a white-hot face at the grille narrows to a thread; the body cools, thins and frays at a ragged end; the grille’s vanes streak it faintly near the slot.
- It grows and dies as the jets do, flickers as one light, and boosting stands in faint shock lines across it.
- The band’s ends burn shorter than its middle (`share`, 0.6 of its length at the ends), so it is a tongue of light off the stern; the slot’s flame runs 1.25 of a jet’s length, not 0.8.

The other ships’ flames take the same path as before: the share is only a sheet’s.

## Remake it

With the dev server up (`npx vite --port 5173`):

```bash
node scripts/exhaust-shots.mjs falcon falcon.png
VIEWS=near LOOKS=0.2:0:1.5,1:1:0.1,1:1:0.2,1:1:1,0.2:0:0.12,0.2:0:0.25,0.2:0:1 COLS=4 node scripts/exhaust-shots.mjs falcon grow-and-die.png
STEPS=8 node scripts/exhaust-shots.mjs falcon small.png
```

The before is the same run with `main`’s `engines.js` in place. The second command is a boost lighting and being let go, frame by frame; the third is a small device’s eight samples a look.
