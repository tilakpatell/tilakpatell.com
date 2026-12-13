// Hogwarts’ entry cutscene script (the design’s §8): the dive from the cloud over the moor, the
// choice between the towers and the water, a hold over the lake while the world builds, and the
// two ends: the station’s arrival on a first visit and the lawn on a later one. The clips are in
// ./shots.js; this is how they are strung together, and what each outro must end on.
//
//   script: lib/cutscene/script.js’s shape, one way (`dive`); `outroEnds` is the arrival’s first
//     shot for a first visit and the lawn’s opening pose for a later one, both read through
//     hogwarts/shared/cutscene.js
// The choice is offered 1 s into `dive-in` for 2 s, the shortest a press made on a busy main thread
// still lands in; the towers are taken if nobody chooses.

import { arrivalShot, openingPose } from '../../../hogwarts/shared/cutscene';
import { CLIPS } from './shots';

export default {
  world: 'hogwarts',
  to: '/hogwarts',
  colour: '#b8c8e8',
  card: { as: 'A first-year', world: 'Hogwarts' },
  outroEnds: { first: arrivalShot(), later: openingPose() },
  ways: {
    dive: {
      first: 'dive-in',
      choice: {
        at: 1,
        window: 2,
        options: [
          { id: 'towers', clip: 'dive-towers', key: ['ArrowLeft', 'a', 'A'], pad: 'left', words: 'Over the towers' },
          { id: 'water', clip: 'dive-water', key: ['ArrowRight', 'd', 'D'], pad: 'right', words: 'Down to the water' },
        ],
        fallback: 'towers',
      },
      hold: 'dive-hold',
      outros: { first: 'dive-station', later: 'dive-lawn' },
    },
  },
  clips: CLIPS,
};
