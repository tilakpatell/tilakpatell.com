# The map's page stays over the flight after the hand-back

Found 2026-12-16 by the planet flight screen lane, in software GL on the dev server at 1280 × 800 (`scripts/descent-film.mjs --quality low`, falcon onto E:1,0:256:2 and E:0,0:103:1). Pictures: `pictures/planet-entry-handback-software.jpg` on `claude/pictures-planet-flight`.

- **What is wrong.** After the dive hands over, the address is `#/fly/…` and the flight's world draws, `__RUNTIME__.status` is `on`. But the page in `<main>` stays the map's (`.universe-page`, no `.fly-stage`) for 10 s to 130 s. During that time the map's HUD ("Esc MENU", "Hold 0/12") sits over the planet, and the flight's Menu, speed and height, and touch stick are not there.
- **Ruled out.** The flight page's code arriving late. `claude/flight-page-ahead` makes `shared/flight.js`'s `ahead()` ask `lib/pageAhead.js` for `/fly`, and the gap was still 129 s with it. That change is not merged and need not be.
- **Next.** Find what holds the old route once the address has changed: App.jsx's `Suspense` with React Router's transitions, `WorldGate` (`Gate` in App.jsx), or the Fly page suspending on the world the map hosted (`flight.js` `world`, "pages/Fly.jsx, which then adopts it"). Time `.fly-stage` against the address in a production build on a real GPU (the preview build's map did not come up in software GL).
