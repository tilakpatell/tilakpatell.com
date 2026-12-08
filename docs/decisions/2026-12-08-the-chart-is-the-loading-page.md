# The chart is the loading page, how far along under it, the ship in a brief beside them

## Context

The owner, 2026-12-08, of the map’s loading page ([the chart](2026-12-07-the-loading-page-charts-the-universe.md)): “improve the layout of the loading screen and animations and also the performance … it’s weird that the loading bar is on the side with the ship”. The card in the left column held the ship’s portrait, its crew, the title, the bar, the stages, the percentage and the keys. The chart filled the rest, and its count sat alone in the far corner. How far along the universe had charted was read beside a picture of the ship, a long way from the chart that showed it.

The page’s own cost was measured in a throwaway preview (the veil held at a step), in software GL at 1440 × 900. A step of the load (React’s render and commit, then the browser’s style and layout, in a production build) took 0.70 ms with 342 nodes. With the page at rest, the compositor spent 2.65 to 3.03 s of every 4 s drawing it. The sweep turned inside a ring that clipped it round, so each frame drew a mask.

## Decision

**The chart is the page; how far along stands under it; the ship has a brief of its own.**

- **The chart.** It sits in the middle, set down on its progress. A wide screen’s spare width goes either side of the pair, and a narrow one’s spare height goes above it.
- **The progress.** Under the chart: the title and the percentage, then the bar drawn as the wait’s four stages, a segment each with its name under it. Each segment fills as far as the wait is through its stage, and a light runs along the stage in hand. Below that come what it is doing and how many worlds and regions are charted.
- **The brief.** With a ship, it stands to the left in the skin’s frame: the portrait, whose ship it is and its keys. On an upright screen it goes under the progress.
- **The house veil (`worlds/LoadingVeil.jsx`).** It takes a `brief`, and gives each stage its own segment (`loadingSteps.js`’s `stageFills`). The segments are hidden unless a world’s sheet draws the bar as them, so the Road’s, the Red Book’s and Hogwarts’ veils are as they were. Its `art` went, since the map was its only user.
- **Motion.** The page comes in (the chart opens, the rest rises to it) and goes out into the map (the chart is flown into as the veil fades). With less motion it only fades.
- **Cost.** The chart’s paper and home are memoised. The sweep turns unclipped, since it and the ring are both round about their middle. Under the arrival’s card, which hides this page, every animation in it is paused.

## Consequences

- The bar is read with the chart it describes, and the stages are the bar, not a row beside it. The ship is something to read while waiting, apart from the wait itself.
- Measured the same way: a step of the load takes 0.62 ms with 296 nodes. At rest the compositor draws the page in 1.78 to 1.97 s of every 4 s, a third less. In dev, a step went from about 2.2 ms to about 1.3 ms.
- The segments are equal, so the bar’s fill is not the percentage: at 50 % the third of four stages is half full. The number says how far; the segments say which part.
- At rest the main thread now does a style pass 12 times a second, against 9.5 before (17 ms of every 4 s, against 11). The light on the stage in hand is about two of those a second, one each time its animation starts over: without it, 10 a second.
- The brief’s keys are written in `LoadingChart.jsx`, as the card’s were in `UniverseMap.jsx`, not read from the guide’s.
- With no ship, the progress leaves 8 rem under it for the camera’s line (`menu/LookPrompt.jsx`), a measure of that line as it is.

## Revisit when

- The stages’ shares change much (`loadSteps.js`’s `SHARES`), or a stage is added: equal segments may then mislead.
- The camera’s line changes height, or moves from the foot.
- Phones get the Universe.
- The page is measured on a real graphics chip, where the compositor’s share may be too small to matter.
