# The nav map is a star chart seen through a camera: a plane of sectors with no edge, the dialog’s whole ground

**Date:** 2026-11-30 · **Status:** accepted · **Where:** `src/components/universe/chart/{camera,stage,paint,useStageFrame}.js`, `chart/NavChart.jsx`, `chart/projection.js` (`lens`), `chart/marks.js` (the presets), `src/components/universe/{NavMap.jsx,navmap.css}`, `scripts/lib/navmap.mjs`, `scripts/navmap-check.mjs`

## Context

The owner, of the endless universe’s map and its sectors: it looks like garbage, redesign it and make it really nice; then, of the first cut: make the labels and the sectors clear, not cluttered, and make it feel like the infinite universe it is, not just a circle. What lane 6a built (`specs/2026-10-18-endless-universe-design.md`, section F) was sound underneath and poor to look at:

- A circle 690 px across in a dialog 1,220 wide: a porthole with a third of the frame empty round it.
- The 0.375-power radial scale, re-centred on the ship. It kept near and far on one chart, and paid for it everywhere else: a sector, a square in the world, was drawn as a bent quadrilateral that changed shape as the ship moved; distance meant nothing to the eye; “3D” was dots on stems over a flat black disc of 900 specks.
- The places were CSS dots. Nothing on it said space: no depth, no light, no plane for the sectors to lie on.

## Decision

- **A real camera** (`chart/camera.js`): the chart is a plane seen in perspective from above and behind the focus, on a true scale. A sector is a square, half as far is half as far, the far side of the plane runs off toward a horizon. The zoom brings near places apart, as it does on every star map worth the name; the levels (system, neighbourhood, universe) already thin what’s shown. It opens low over the plane, tipped 1.05 rad from straight down through a wide lens (the eye two ranges off), so the plane runs to a horizon in sight along the stage’s top; it turns and tilts to 1.3, and “Look straight down” still flattens it (its button then tips it back).
- **No rim.** Space has no edge, so the chart has none: no circle, no disc, no ring at the range. The plane runs on in every direction and its light gives out with the distance (`stage.js`’s `lightAt`: whole to 1.6 ranges from the focus, gone by 6), with a glow along the horizon it runs out to. A place is on the chart where it is drawn on the stage, however far past the range, fainter the further off; one off the stage is not held at its edge (only the ship, Home, the pick and lane 6b’s pinned are). `range` still says how far a hand’s width of the chart reaches: it is the zoom, not a boundary.
- **Never a pile of words.** The grid is two at once, the squares and a finer one that comes in as its own squares pass 12 px, so a zoom never ends in a bare floor or a haze of lines; the bar says what a square is. Only the focus’s sector is named, and the eight round it once a sector is 230 px across. Names thin where places crowd (within 54 px of one already named, the more important first: a neighbourhood from far off is its name and its lights, its worlds’ names coming in as the chart closes) and where the light is giving out; a thinned place keeps its light and shows its name on a hover, a pick or from the list. Every name sits on glass.
- **One projection module, two lenses** (`chart/projection.js`): a view whose `lens` is `'camera'` goes to `camera.js`; one without is the old radial scale, untouched. The flat mini-map (Home’s teaser, and the map with 3D off) keeps the radial scale, because it has to show the stations a thousand units out and the neighbourhoods four hundred thousand out in one still picture with no zoom to lean on. `place.js`, `input.js`, `useChartView.js` and lane 6b’s marks work on either without knowing which.
- **The stage is the dialog’s whole ground** (`chart/NavChart.jsx`, `navmap.css`): the chart fills the frame and the header, the filters, the side panel and the bar float over it on glass. `chart/useStageFrame.js` measures what they leave clear; the focus sits in that, a pinned mark is held in it, and no name is put under a panel. On a phone the stage is a box of its own over the panel, as before.
- **Painted, not laid out** (`chart/paint.js`, a 2D canvas, redrawn when the view or the marks change and never on a frame of its own): a haze and three layers of stars that slide as the chart turns; the plane’s light under the focus and along its horizon; the sectors’ grid; the focus’s sector lit and named in its corner; a small needle for north; each place a light of its kind on its stem (a world a lit bead, a station a diamond, a system a star with its reach, a nebula a cloud, a black hole its disc, a portal its ring). What moves or is yours stays SVG (the ship, the course, the sight on the place picked, pilots, fights, events), and every place is still a button with its name.
- **No new renderer, no new loop, no dependency.** A WebGL scene of its own would have been a renderer outside the runtime (`docs/health/RULES.md`, budgeted and only falling), and the galaxy’s way (its holotable drawn by the world’s own renderer) would have put the chart inside `scene.js`, out of reach of the mini-map’s page and of a test. A 2D canvas draws this in well under a frame.

## Far, like a universe (the same day, the owner again: make everything further, so it seems far and like a universe or a galaxy; and why are all the planets so close together)

- **The camera came down.** 0.86 rad and a 2.6 lens showed a tidy board; 1.05 and 2 show depth: what is far falls well away, and the horizon is on the stage.
- **Stars strewn through space** (`stage.js`’s `stageDust`): a few to every square of the grid, fixed in the world, over and under the plane, the finer squares’ round the focus as they come in. They are no place’s; they are the empty space made visible, sliding and parting as the chart moves, at every zoom from a system to everything. One to about every 46 px each way at the focus, fewer in the far squares, from a hash stirred as murmur does (a plain sum of products left them in rows).
- **A far place is a far light.** A place’s light is 0.62 of its size at the universe’s zoom and 0.8 at the neighbourhood’s; one whose name has thinned out is half that again, on no stem.
- **A crowd of generated planets is not drawn.** A system’s planets are a few thousand units from one another; on a true scale a sector across, the hundred and twenty round the ship (`places/genMarks.js`) were a heap of lights on one spot. A generated place within 54 px of one already named is left off the chart altogether till the chart is close enough for it to stand apart, so from far out there are a few, far apart, and the rest come in one by one as it closes on them. A hand-made place in a crowd keeps a small light: it is one of the portfolio’s. The place picked is never let go of.

## The whole window, and your own ship on it (1 December, the owner: expand the map, and let us see our ship as a ship on it)

- **The dialog fills the window.** It was held to 1,220 × 880; on a bigger screen the chart was a panel with the map behind it showing round its edges. Space wants the room.
- **The chart can have all of it.** Its last tool puts the side panel away (`NavMap.jsx`’s `wide`); on a phone the stage takes the panel’s room. A place picked brings the panel, and its card, back.
- **The ship is the ship you fly** (`chart/shipShapes.js`): the Falcon, the X-wing, Rick’s cruiser or the RV, seen from above, lying on the plane with its nose the way it is heading and its engines lit; a plain fighter for a ship the chart doesn’t know. It turns in the plane’s own turn (`planeAngle`), and flattens by half as much as the plane does, so it still reads as itself seen from low over it. Whose ship it is comes from where the page keeps it (`crews.js`’s `SHIP_KEY`), read as the map opens.

## A larger scale (1 December, the owner: so the scale is larger)

- **The chart pulls out to four hundred sectors a range** (`camera.js`’s `reach`, 48,000,000; it stopped at 3,000,000, twenty-five). The mini-map’s scale keeps its own limit. The grid’s squares go on up to 625 sectors.
- **It opens wider** (`stage.js`’s `open`, 2.2 times what the hand-made places need): the first look is the portfolio’s universe as a knot of lights with the Expanse’s named regions all round it.
- **The regions are named across the whole stage** (`chart/farRegions.js`). `regionMarks.js` names the two regions each way round the ship, which from far out is one small knot of names. Past 900,000 the chart names the regions in sight on a lattice of them that coarsens as it pulls out (every second, fourth, eighth…), about nine across the stage’s middle, each washed in its kind’s colour as wide as the stretch it stands for. The lattice is the world’s, so the same regions are named wherever the chart is dragged, and their ids are `regionMarks.js`’s, so none is on the chart twice.
- This is the map’s scale alone: no place has moved and no trip is longer. Spreading the places themselves further apart is a change to the universe (`layout.js`, `neighbourhoods.js`, the trip times and their tests), not to its chart.

## Consequences

- The spec’s “0.375-power family” no longer describes the nav map; it still describes the mini-map.
- The nav map’s frame is no longer `FRAMES.nav` (kept: nothing else reads it now, and it goes when a later change is sure of that) but `stage.js`’s `stageFrame`, in the page’s pixels.
- The browser checks measure the ship from the chart’s focus (`data-focus` on `.navmap-chart`), not the box’s middle, and a name’s edge against the stage’s box, not a circle.
- At the universe’s zoom a neighbourhood’s worlds sit close together, as they did on the radial scale: there they are their neighbourhood’s name and their own lights, and the name opens them.
- `inside`, for a camera view, is “near enough to chart” (4.2 ranges across), not “within the range”. Lane 6b asks the scene for the generated places within 1.25 ranges, so past that the chart shows the hand-made places and the ones you know until its ask is widened for the camera.
- Lane 6b (draft #1361) changes `NavChart.jsx`, `place.js`, `marks.js` and `NavMap.jsx` too. This chart already takes its marks’ fields (`generated`, `pinned`, `under`, the traffic and event shapes, the way back), so its merge keeps this `NavChart.jsx` and its own `place.js`.

## Revisit when

- The sectors have names and characters of their own (#1362’s regions): the plane can tint and name them.
- A phone’s trace shows the repaint during a drag over a frame: the sky and the grid can be kept on a sheet of their own.
