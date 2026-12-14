# The two views meet under a veil, and the switch glides between them

## Context

The owner, 2026-12-07: “The shift from the regular website when we click classic to universe and the UX/UI moves to the corner is abrupt can you find things like this with transitions and make it smoother and more intuitive and responsive. Make sure performance is good.”

Filmed frame by frame at 1280 × 800 (CDP screencast, the dev server, software GL): after the press the light page held for 1.5 s with “Classic site” still pressed while the map’s code came, then went to the map’s dark in one frame (mean brightness 219 to 24 in 16 ms), the nav gone in that frame (`html[data-flight]` set `visibility: hidden`, with nothing to ease) and the map’s smaller switch beside the Esc chip in the corner where nothing had been. The switch’s toast, raised at the press at the pages’ foot, jumped to the map’s top in the middle of showing. Every link across (the home page’s “fly through it”, the flight menu’s pages) cut the same way, and the way back was the same cut from dark to light.

Three ways were weighed. The View Transitions API morphs a named element between two states by itself, but its update must finish inside the browser’s frozen snapshot: the map’s code, seconds on a first visit, would have frozen the screen with no answer to the press, and React Router’s view transitions need a data router, which a `HashRouter` isn’t. A ghost copy of the switch drawn over everything has to look like both views’ switches at once. A veil, a single sheet faded on the compositor, needs neither.

## Decision

A move from one view to the other passes under a veil in the colour of the view it goes to, over the page and under the nav (`src/lib/viewWay.js`, `src/components/ViewWay.jsx`). The face pressed shows at once; the next view’s code is fetched as the veil comes; the router is told only once it is whole (240 ms), so a page already here comes up unseen; it lifts (360 ms) once the next page has had 120 ms of first frames. As it lifts, the switch glides from where it was pressed to its place in the new view, and the nav fades where it stands, out over the map or back in. The switch’s toast waits for the new view. Links across are caught in the capture phase, so the router leaves them to the way. None on a phone (its universe is a card) or for less motion.

## Consequences

The press is answered in 63 ms where the cut came at 337 ms (the production build, software GL, the median of three), and nothing changes in one frame; the map is up about 0.2 s later than it was, the time the veil takes to cover the page, and the whole way is done in about 1.1 s. A slow first visit sees the veil and “Opening the universe” from 0.7 s, not a page that ignored the press. The frames drawn under it go unjudged by the world runtime’s pace. The nav under the map’s flight now fades away and back, for every way it goes, not only this one. The browser’s back and forward across the views still change the page with no veil (a history move has no press to catch before the page goes). A tour step that navigated in code did too, until 2026-12-14: the tour’s moves across now take the way through `viewWay.js`’s `goAcross`, as a link pressed there would, since they are the site’s own moves, not the browser’s.

## Revisit when

The router becomes a data router and the View Transitions API can wait on a page’s code without freezing the screen, or the owner wants the history buttons to take the way too.
