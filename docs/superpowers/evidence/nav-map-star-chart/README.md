# The nav map as a star chart. Evidence

The nav map redesigned (`docs/decisions/2026-11-30-the-nav-map-is-a-star-chart.md`): a real camera on a true scale, the sectors a grid on a plane with no edge, the chart the dialog’s whole ground, its names thinned.

## How the shots were made

- Before: `main` at `d89216547`, 30 November 2026, the nav map opened from the universe map at 1440 × 900.
- After: this branch with `main` at `ee869ceec` merged in (the Expanse’s named regions and the generated planets’ marks), the same steps, then zoomed in to the neighbourhood, turned and tilted with a Shift-drag, Hogwarts picked from the list, the Home system’s chip, and a phone (390 × 844) on its chart.
- With `npx vite --port 5173` up, headless Chromium in software GL, `?quality=low`. JPEG at 82, each well under 1 MB.

## Before and after

| shot | what it shows |
| --- | --- |
| `before/1-open.jpg` | the old chart: a circle in the dialog, the radial scale, dots on a black disc |
| `after/1-open.jpg` | on opening: the plane of sectors running off, the home sector lit, each neighbourhood its name and its lights, the Expanse’s regions named in their colours over a wash of them |
| `after/2-neighbourhood.jpg` | closed in on the Core: the sector named in its corner, the finer grid under the squares, the wonders and the generated planets round the ship on their stems, their names thinned |
| `after/3-tilted.jpg` | turned and tipped: north’s needle turned with it |
| `after/4-picked.jpg` | Hogwarts picked: the chart gone to its sector, the sight on it, the course to the ship held at the stage’s edge |
| `after/5-home-system.jpg` | the home system: the sun, the belt, the stations as diamonds, the way out over the bar |
| `after/6-phone-chart.jpg` | a phone: the stage a box of its own over the panel |
| `after/7-ship.jpg` | the ship you fly, as itself (here the Falcon), lying on the plane with its nose the way it’s heading |
| `after/8-expanded.jpg` | the chart given the whole dialog, the side panel put away |
| `after/9-far-out.jpg` | pulled out till a square is 25 sectors: the hand-made universe a knot under the ship, the Expanse’s regions named across the stage |
| `after/10-furthest.jpg` | as far as it goes, a square 125 sectors |

## The checks

- `npm run lint`, `npm test` (1,982 files, 21,530 tests), `npm run build` and `node scripts/health.mjs --check --skip build`: green. The measure: `renderers` 13 of 14 and `loops` 55 of 58, as on `main` (the chart is one 2D canvas, painted when the view or the marks change).
- `scripts/navmap-check.mjs` measures the ship from the chart’s focus (`data-focus`) and a name against the stage’s box. Its step “it opens at the neighbourhood’s zoom” fails on `main` too: the map has opened at the universe’s since the neighbourhoods were spread out.
