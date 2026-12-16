# The reticle is line, and its now is a shape

On 2026-12-15, `claude/flight-sight-reticle` drew the flight HUD’s reticle in the sight’s one language ([the design](../../specs/2026-12-15-lock-on-and-flight-sight-design.md), §2, §3.1 and §3.2), on both maps.

The owner: “I really dont like the lock on gui and visuals and stuff improve all aspects of it”. The reticle was a 24 px ring that turned red and glowed when a shot would land, scaled up and flooded white on a hit, and crossed two gradients for a kill, at the same pixel size on every screen.

Now it is `FlightHud.jsx`’s svg, one viewBox unit a `--sight-u` (a pixel to a 1080-tall view, 2 px at 2160, a quarter more on a tablet): four arcs of a 13-unit ring and a dot at rest; when a shot will land the arcs meet in a whole ring drawn in to 9 units, the dot gives way to four ticks and the line takes the map’s `--hot`, so “now” is a shape as well as a colour; a hit is four ticks outside the ring, a weak spot’s the same doubled in amber, a kill’s eight. No glow and no fill; a sharp dark keel under the line holds it on a bright planet; with motion reduced each state is a cut. `sight.test.js` holds the language by reading the sheet and the markup; `tints.test.js` holds a world’s `--hud-reticle-line` as its stroke (it read a border before); `FlightHud.test.jsx` pins the new markup.

Seen here in a still page of every state on black, sand and blue, at one and two device pixels; not yet in flight on the owner’s desktop (the shot script comes with the pick’s mark).

Left: the names kept clear of the reticle (`sceneLabels.js`’s `NOSE_CLEAR`) are still bare pixels ([the line](../../left/universe-flight/the-sight-names-clear-in-units.md)).
