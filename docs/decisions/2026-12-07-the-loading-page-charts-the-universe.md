# The loading page charts the real universe as it loads

## Context

The owner, 2026-12-07, after [the universe wears a character](2026-12-07-the-universe-wears-a-character.md): “I don't like the charting the universe page it needs to be better.” That page is the map's wait (`UniverseMap.jsx`'s `LoadingVeil`): with a ship, its portrait, whose it is, the stages, the bar and the keys. It stood in the middle of the screen over a few rings drawn as a background, the same at 0 % as at 99 %. The rings charted nothing, and the name promised a chart.

The wait is longest in its middle. Measured in software GL, the shader stage holds the bar at 14 to 24 % for about four seconds before the rest comes at once. Through that stretch the page showed nothing moving but the bar.

## Decision

**The page is a chart of the real universe, charted out from home as it loads** (`universe/loadingChart.js`, pure and tested; `LoadingChart.jsx`, the veil's backdrop):

- The home system's six stations are in the middle. Each neighbourhood sits at its true bearing, its distance squeezed so the farthest sits just inside the rim, and its worlds spread out so each has a dot.
- A ring marks how far it has charted. It grows with the load's progress, quickest at first (`reachAt`: `k ** 0.4`). Its first world comes in as the charts are in, all but the far two neighbourhoods by halfway, and those by nine tenths.
- A sweep turns inside the ring. Each charted world lights as the sweep passes its bearing.
- A neighbourhood's ring, its name and its worlds come up as the reach takes it in. A count under the chart says how many worlds and regions.

**Everything that moves is a transform or an opacity.** The browser runs those on its own while the page is busy sending the world to the graphics chip. The sweep and the worlds' lights start together, so each light waits for its own bearing. With reduced motion there is no sweep and no light, and the reach steps.

**The card moves to a column on the left, in the skin's frame**, with the percentage big under the stages. On an upright or narrow screen the chart sits over the card. On a stage too narrow for the names, the chart is the dots alone and the count says the rest. The chart wears the skin's accent, ink and type (`loadingChart.css`, from `skins.css`), so it shifts with the HUD.

**The names stay clear of each other and of the bearings.** A name reads away from the middle, and towards it past `RIM` (0.85 of the way out), where the bearings are. The bearings are numbered at the four quarters only, and the chart's size leaves the names on either side their room.

## Consequences

- The wait now shows the universe you are about to fly, in its own shape. It is progress you can read, and it keeps moving while the page is busiest.
- The chart is drawn from `neighbourhoods.js`, `layout.js` and `universes.js`, so a new world or neighbourhood shows itself with no change here. Where its name goes is a rule, not a measurement: a neighbourhood added beside another, or near a quarter's bearing, can put two names together.
- The reach follows the load, not the clock. If the load stalls, the chart stalls, though the sweep keeps turning.
- A neighbourhood's name lists all its worlds as soon as its first is charted.

## Revisit when

- A neighbourhood is added or moved: look at the chart at 1280 × 720 and 1024 × 768 for names that meet.
- The load gets so quick that the chart is never seen.
- Phones get the Universe, and the page needs a layout for a phone.
