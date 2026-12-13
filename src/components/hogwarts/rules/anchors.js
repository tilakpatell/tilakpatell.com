// Where things stand on the grounds that more than the world needs to know: the lawn you open on,
// and the places the arrival’s shots are hung from. They were in module.js; they are here so the
// entry cutscene (through hogwarts/shared/cutscene.js) and the world read the same numbers, and
// the world’s page of exports is unchanged (module.js still exports both). Pure.
//
//   SPAWN: { at: [x, z], yaw }  where you stand when the world opens: the lawn below the castle’s
//     east front, the castle up the slope to the west with the lake beyond it
//   ANCHORS_C: { route, castle, crown, cave, middle, shore, water }  the arrival’s lake on the
//     grounds (world/arrival/shots.js’s anchors, in this world’s frame): the boats from the south
//     shore’s strand straight across the Black Lake toward the castle’s cliff, in to the boathouse
//     at its foot; the castle on its crag, its middle and the Astronomy Tower’s tip
//     (castle/plan.js), the cave mouth beside the boathouse, the lake at 0

export const SPAWN = { at: [196, -14], yaw: 1.36 };

export const ANCHORS_C = {
  route: [
    [38, 440],
    [34, 404],
    [26, 336],
    [14, 254],
    [0, 172],
    [-12, 112],
    [-20, 76],
  ],
  castle: [0, -40],
  crown: [-82, 152, -86],
  cave: [-8, 52],
  middle: [-10, 96, -30],
  shore: { jetty: [38, 446], bank: [46, 470] },
  water: 0,
};
