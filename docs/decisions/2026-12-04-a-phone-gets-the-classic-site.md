# A phone gets the classic site, and the universe says it needs a bigger screen

**Date:** 2026-12-04 · **Status:** accepted · **Where:** `src/lib/handheld.js`, `src/components/handheld/{Handheld.jsx,BigScreen.jsx,rules.js,handheld.css}`, `index.html`'s first script, `src/lib/gpu.js` (`mode3D`), `src/components/ViewSwitch.jsx`, `Nav.jsx`, `tour/TourHost.jsx`, `settings/Settings.jsx`, `App.jsx`

## Context

The owner: the mobile version doesn't work at the scale the project has grown to. On a phone, remove the universe, send the visitor to the classic site, and tell them, in the site's own look, that the universe needs a laptop, an iPad or another bigger, more powerful device, and to try it there. The switch between the views should say the same.

Until now a phone got everything: the intro, the universe map, every world (the heavy ones behind WorldGate's ask), and the 3D on the classic pages (the colours' backgrounds, the projects' cartridges, the jumps).

## Decision

- **A phone is a touch screen under 600 CSS pixels on its short side** (`lib/handheld.js`'s `isHandheld`): a phone's name in the user agent, a coarse pointer or touch points, on a screen whose shorter side is under `SHORT_SIDE`. Tablets are not phones: an iPad mini is 744, an Android tablet 600 and up, an unfolded foldable over 600. A desktop browser in a narrow window is not one either (no touch, no phone's name, and its screen is the monitor). `lib/device`'s `phone` still counts tablets with phones for the quality tier; this is narrower.
- **A phone is kept to the classic site** (`components/handheld/Handheld.jsx`, around the routes). The universe map, every world and Battlefront are for bigger screens (`rules.js`'s `bigScreenOnly`: `flownAt` or `needsGpu`). A link to one, tapped anywhere, goes nowhere and opens the card; an address of one (shared, typed, or a jump from ⌘K) is swapped for the page the visitor was on, or that place's classic page (`stayAt`), and opens the card naming the place. The front door opens on the home page and says nothing (changed 2026-12-05, the devices lane: a phone’s first sight of the site was a sheet about what it could not have; now it is the site, and the home page’s own line, “There’s a universe of 3D worlds too, for a bigger screen”, opens the card when tapped).
- **The card** (`BigScreen.jsx`): a short sheet from the foot of the screen on the house dialog's surface, under a strip of sky drawn in CSS (a planet in the colour's accent: no 3D). “{Place} needs a bigger screen”, what the universe is, where it opens (Laptop, Desktop, iPad), Keep reading, and the place's link to send to oneself (the share sheet where there is one, else Copy the link).
- **The switch says it too.** On a phone the view is always Classic; Universe opens the card (`ViewSwitch.jsx`), and the phone menu says under the switch that the universe opens on a laptop, a desktop or an iPad. The menu drops the music room (a world). ⌘K's cockpit opens the card, the intro is never shown (index.html's first script copies the rule; `handheld.test.js` holds the copy to the same numbers), and the tour offers only the hiring tour, the one that stays on the pages.
- **The classic pages are flat on a phone by default**: Auto in Settings' 3D is 2D there (`lib/gpu`'s `mode3D`), so every page shows its 2D version and fetches no three.js. On still draws in 3D, as the visitor's own pick.
- **`?universe=on` lets a phone in for the visit** (kept as `tp-universe-phone` in session storage; `?universe=off` takes it out): for the owner trying a world on a phone, and for the scripts that check worlds at a phone's size.

## Consequences

- A phone downloads none of the universe's code or assets: the front door goes to `/home` before the map's chunk is asked for, and no world route is rendered.
- The worlds' touch controls, the phone HUD and WorldGate's phone ask stay: tablets use them, and `?universe=on` reaches them.
- A script that emulates a phone (`autopilot-check --phone`, the world checks with `devices['iPhone …']`) now sees the classic site on a world's address unless it adds `?universe=on`.
- The tour's player and mixed audiences, the universe's guide pages and the checklist's map rows are still written for every device; on a phone they lead to the card.

## Revisit when

- A world is built light enough for a phone: `bigScreenOnly` can let it through by path.
- Visitors on small tablets or foldables are sent the wrong way: `SHORT_SIDE` is the one number.
