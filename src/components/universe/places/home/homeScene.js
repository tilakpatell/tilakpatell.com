// Home’s own scene (homeDress.js finds it by its name): the owner’s Home
// station, the concourse, staged in the dock (station/scene.js: built by
// station/stage.js from station/home/station.js, stood by
// station/home/plan.js’s turn and move, what it blocks the walker’s). Its
// panels are read by the plan’s own spots (the dock’s cards, homeWords.js),
// its things to do are the plan’s too (the course and the bar open their
// sheets, homeSheets.jsx; a postcard says what it says), and the rest of
// what he made usable (the orrery set turning, the telescope, the EVA
// console) is a spot of the dock’s that says what his card said. The garden’s
// bronze is the concourse’s own Meshy piece, at the level’s cut.
//
// createScene({ tier, things, add, stage: { renderer, scene }, keep, load, url }) → { ready, update(dt, me),
//   view(camera, more), cube(), noAO(), offers(spot), use(spot), dispose() }

import { createStationScene } from './station/scene';
import { AT, TURN, roomOf, solidsOf } from './station/home/plan';
import { SCOPE_SAYS, postcardsOf } from './home';
import { PAGES } from './station/home/data';

export function createScene({ tier, detail, things, add, stage, keep, load, url }) {
  const lines = new Map(postcardsOf().map((c) => [c.id, c.line]));
  return createStationScene({
    module: () => import('./station/home/station'),
    stand: { id: 'home', TURN, AT, solidsOf },
    roomOf,
    tier,
    detail,
    things,
    add,
    stage,
    keep,
    load,
    models: url ? { statue: url('home/bronze') } : {},
    // (the departures board’s six: every station of the site is open)
    stations: PAGES.map((p) => ({ id: p.id, name: p.label, what: p.line, accent: p.accent, built: true })),
    // (E at a postcard: what it says; the course and the bar open their sheets)
    answer: (spot) => (lines.has(spot.use) ? { say: lines.get(spot.use) } : spot.use === 'scope' ? { say: SCOPE_SAYS } : undefined),
  });
}
