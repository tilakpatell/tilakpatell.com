// The Projects station’s own scene (homeDress.js finds it by its name): the
// owner’s reference station, staged in the dock (station/scene.js: built by
// station/stage.js from station/projects/station.js, stood by
// station/projects/plan.js’s turn and move, what it blocks the walker’s, each
// thing it lets you use a spot of the dock’s).
//
// createScene({ tier, things, add, stage: { renderer, scene }, keep }) → { ready, update(dt, me), view(camera, more),
//   cube(), noAO(), offers(spot), use(spot), dispose() }
//   noAO(): what the contact shade leaves out (dockScene.js’s occlusion())
//   cube(): the hangar’s cube, for the ship and who walks to reflect (dockScene.js wears it on them)

import { createStationScene } from './station/scene';
import { AT, TURN, solidsOf } from './station/projects/plan';

export function createScene({ tier, detail, things, add, stage, keep }) {
  return createStationScene({ module: () => import('./station/projects/station'), stand: { id: 'projects', TURN, AT, solidsOf }, roomOf: (zone) => (zone === 'hangar' ? 'bay' : zone), tier, detail, things, add, stage, keep });
}
