# Either of the crew on a generated planet, and Rick’s portal gun: before and after

2026-12-14, for pull request #2455 (merged), at the photoreal orchestrator’s ask for the owner: every change shows its before and after.

Every picture is headless Chromium on software GL (SwiftShader), 1280 × 720, JPEG at 88, at High (`?quality=high`), the cruiser chosen (`tp-universe-ship`). No real GPU drew these.

- **Before** is `82c18876`, the commit the change was cut from.
- **After** is `23bf63b9`, the pull request’s head. It has `main` merged in, so it also carries what `main` gained that day: the planet flight’s physical look (the ground’s colour differs for that, not for this change).

## The pairs

| view | before | after | what to look at |
| --- | --- | --- | --- |
| a generated planet, on foot, behind Rick | `planet-walk-before.jpg` | `planet-walk-after.jpg` | the gun in his hand; the prompts offer `X Play Morty` and `F Fire the portal gun`, where there was only boarding |
| the same, after F | `planet-portal-before.jpg` | `planet-portal-after.jpg` | before, F did nothing on foot; after, the site’s own portal stands where the shot landed, with its green light on the grass |
| the same, out of his eyes (V) | `planet-eyes-before.jpg` | `planet-eyes-after.jpg` | the gun at the bottom right: the tube of fluid, the display at C137, the dial; the portal from the shot before is still open |
| a landing on the map (Middle-earth), out of his eyes | `map-eyes-before.jpg` | `map-eyes-after.jpg` | the old gun of a few boxes against the modelled one; its display reads the right way round |

## How they were made

Each side on Vite’s dev server by itself (two at once share one dependency cache and one of them serves stale bundles). The planet: `#/fly/e:1,0:0:1` with `&gpu=webgl`, then `__FLIGHT__.landing.land()` and `.out()` until the phase is `walk`, a wait for the figure, the shot, F, the shot, V, the shot. The map: `#/universe`, `__universeDebug.startFoot({ id: 'middleearth' })`, first person, the shot. The camera is where the game puts it both times; nobody walked or turned.

## What they don’t show

Morty played (X), the harvest’s beam (H), the walk through the portal back to the ship, a controller, a tablet’s touch. Those were checked in the browser on the day (the record: `docs/superpowers/landed/universe.md`), not pictured here.
