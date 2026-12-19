// The ships walked on foot (insideOf.js's `walk`), a row each: what the walk (./falconWalk.js's createAboard) needs to
// know of a ship to stand you up in it and take you round. Pure but for the builds, which are fetched lazily.
//
//   WALKS: { [kind]: {
//     name                     the ship's name, on the walk's card
//     plan                     its rooms in the rooms library's format, with spots.seat (where you stand up and sit
//                              down), solids, and the uses E does something at
//     load() → Promise<{ buildInside({ tier }) }>   what is drawn, fetched the first time you stand up
//     reach(x, y, z, room)     the use in reach, or null
//     ladder(room, dir)        the stop a ladder takes you to, up (1) or down (-1), or null (a ship with none)
//     words                    what E says at a use, by its id, over the use's own `say` (a use ./activities.js
//                              works says its own words: these stand while its things are still being hung)
//     back                     the way back to fly, on the line on foot (FootHint.jsx): { keys, touch }
//   } }
//   walkOf(kind) → its row, or null
import { FALCON, ladderStop, reachOf } from './falcon';
import { RV, reachOf as rvReachOf } from './rooms/rvPlan';

export const WALKS = Object.freeze({
  falcon: Object.freeze({
    name: 'Millennium Falcon',
    plan: FALCON,
    load: () => import('./falconBuild'),
    reach: (x, y, z, room) => reachOf(x, y, z, room),
    ladder: (room, dir) => ladderStop(room, dir),
    words: Object.freeze({
      table: 'Dejarik: the holograms are warming up',
      bunk: 'A bunk, made up',
      station: 'The engineering station: hyperdrive, shields and the sublight drive, coming up',
      ramp: 'The ramp is sealed: we are in space',
    }),
    back: Object.freeze({ keys: 'at the pilot’s seat, back to the controls', touch: 'Board at the pilot’s seat to fly again' }),
  }),
  rv: Object.freeze({
    name: 'The RV',
    plan: RV,
    load: () => import('./rooms/rv'),
    reach: (x, _y, z, room) => rvReachOf(x, z, room),
    ladder: () => null,
    words: Object.freeze({
      door: 'The coach door is bolted while she flies',
      galley: 'The galley: stove, sink and stainless counter',
      radio: 'The scanner is warming up',
      dinette: 'The dinette booth, tucked behind the cab',
      bed: 'The rear berth at the back of the coach',
    }),
    back: Object.freeze({ keys: 'at the driver’s seat, back to the wheel', touch: 'Board at the driver’s seat to drive again' }),
  }),
});

export const walkOf = (kind) => (typeof kind === 'string' && Object.hasOwn(WALKS, kind) ? WALKS[kind] : null);
