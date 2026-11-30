# The nav map is a star chart seen through a camera, and it is the dialog’s whole ground

**Date:** 2026-11-30 · **Status:** accepted · **Where:** `src/components/universe/chart/{camera,stage,paint,useStageFrame}.js`, `chart/NavChart.jsx`, `chart/projection.js` (`lens`), `chart/marks.js` (the presets), `src/components/universe/{NavMap.jsx,navmap.css}`, `scripts/lib/navmap.mjs`, `scripts/navmap-check.mjs`

## Context

The owner, of the endless universe’s map and its sectors: it looks like garbage, redesign it and make it really nice. What lane 6a built (`specs/2026-10-18-endless-universe-design.md`, section F) was sound underneath and poor to look at:

- A circle 690 px across in a dialog 1,220 wide: a porthole with a third of the frame empty round it.
- The 0.375-power radial scale, re-centred on the ship. It kept near and far on one chart, and paid for it everywhere else: a sector, a square in the world, was drawn as a bent quadrilateral that changed shape as the ship moved; distance meant nothing to the eye; “3D” was dots on stems over a flat black disc of 900 specks.
- The places were CSS dots. Nothing on it said space: no depth, no light, no plane for the sectors to lie on.

## Decision

- **A real camera** (`chart/camera.js`): the chart is a plane seen in perspective from above and behind the focus, on a true scale. A sector is a square, half as far is half as far, the far side of the plane runs off toward a horizon. The zoom brings near places apart, as it does on every star map worth the name; the levels (system, neighbourhood, universe) already thin what’s shown. It opens tipped 0.74 rad from straight down, turns and tilts to 1.18, and “Look straight down” still flattens it (its button then tips it back).
- **One projection module, two lenses** (`chart/projection.js`): a view whose `lens` is `'camera'` goes to `camera.js`; one without is the old radial scale, untouched. The flat mini-map (Home’s teaser, and the map with 3D off) keeps the radial scale, because it has to show the stations a thousand units out and the neighbourhoods four hundred thousand out in one still picture with no zoom to lean on. `place.js`, `input.js`, `useChartView.js` and lane 6b’s marks work on either without knowing which.
- **The stage is the dialog’s whole ground** (`chart/NavChart.jsx`, `navmap.css`): the chart fills the frame and the header, the filters, the side panel and the bar float over it on glass. `chart/useStageFrame.js` measures what they leave clear; the disc is fitted to that, a pinned mark is held in it, and no name is put under a panel. On a phone the stage is a box of its own over the panel, as before.
- **Painted, not laid out** (`chart/paint.js`, a 2D canvas, redrawn when the view or the marks change and never on a frame of its own): a haze and three layers of stars that slide as the chart turns; the plane’s light under the focus; the sectors’ grid, a sector a square, finer inside one and coarser from far out, cut where the light gives out; the focus’s sector lit and every sector in sight named in its corner; rings at round numbers of ship-lengths, the rim ticked with its north; each place a light of its kind on its stem (a world a lit bead, a station a diamond, a system a star with its reach, a nebula a cloud, a black hole its disc, a portal its ring). What moves or is yours stays SVG (the ship, the course, the sight on the place picked, pilots, fights, events), and every place is still a button with its name.
- **No new renderer, no new loop, no dependency.** A WebGL scene of its own would have been a renderer outside the runtime (`docs/health/RULES.md`, budgeted and only falling), and the galaxy’s way (its holotable drawn by the world’s own renderer) would have put the chart inside `scene.js`, out of reach of the mini-map’s page and of a test. A 2D canvas draws this in well under a frame.

## Consequences

- The spec’s “0.375-power family” no longer describes the nav map; it still describes the mini-map.
- The nav map’s frame is no longer `FRAMES.nav` (kept: nothing else reads it now, and it goes when a later change is sure of that) but `stage.js`’s `stageFrame`, in the page’s pixels.
- The browser checks measure the ship from the chart’s focus (`data-focus` on `.navmap-chart`), not the box’s middle, and a name’s edge against the stage’s box, not a circle.
- At the universe’s zoom a neighbourhood’s worlds sit close together, as they did on the radial scale; their neighbourhood’s name opens them.
- Lane 6b (draft #1361) changes `NavChart.jsx`, `place.js`, `marks.js` and `NavMap.jsx` too. This chart already takes its marks’ fields (`generated`, `pinned`, `under`, the traffic and event shapes, the way back), so its merge keeps this `NavChart.jsx` and its own `place.js`.

## Revisit when

- The sectors have names and characters of their own (#1362’s regions): the plane can tint and name them.
- A phone’s trace shows the repaint during a drag over a frame: the sky and the grid can be kept on a sheet of their own.
