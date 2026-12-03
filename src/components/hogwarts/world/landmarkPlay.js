// What the landmarks do to the player, kept out of module.js: the two stones
// laid on the slope below the Whomping Willow for its knot (quest 7), a stone
// come down on the knot stilling the tree, and each frame’s answer from
// grounds.step acted on: the Willow’s clout throws you clear, the forest’s
// fog turns you about, and what the term counts goes to the page.
//
//   createLandmarkPlay({ grounds, wand, walker, feel, tell, houseOf, makeStone, floorAt }) → {
//     after(out, s)   called with grounds.step’s answer and the walker’s state, each frame
//     knock()         the knot struck, as a stone come down on it would (the checks’) }

import { placeById } from '../rules/places';

// where the stones lie, from the Willow: out of its reach
const STONES = [
  [16, 6],
  [17.5, 3.5],
];
const FALLING = 0.002; // m a frame: a stone coming down, not one at rest

export function createLandmarkPlay({ grounds, wand, walker, feel, tell, houseOf = () => 'gryffindor', makeStone, floorAt }) {
  const [wx, wz] = placeById('willow').at;
  STONES.forEach(([dx, dz], i) => {
    const object = makeStone();
    const x = wx + dx;
    const z = wz + dz;
    object.position.set(x, floorAt(x, z), z);
    wand.add({ id: `willow-stone-${i + 1}`, kind: 'stone', object, r: 0.25, mid: 0.13 });
  });
  const was = new Map();
  // a stone come down on the Willow’s knot (Leviosa’s and let go, or thrown): it stills the tree
  const knot = () => {
    const w = grounds.willow;
    if (!w) return;
    for (const th of wand.things.values()) {
      if (th.kind !== 'stone' || th.held || th.gone || !th.object) continue;
      const p = th.object.position;
      const y = was.get(th.id);
      was.set(th.id, p.y);
      if (y != null && y - p.y > FALLING && Math.hypot(p.x - w.knot[0], p.z - w.knot[2]) < w.KNOT_R && Math.abs(p.y - w.knot[1]) < 1.2) grounds.landmarks.knock();
    }
  };
  return {
    after(out, s) {
      if (out.throw) {
        walker.place([s.x + out.throw[0], s.z + out.throw[1]], s.yaw);
        feel.trauma(0.6);
      }
      if (out.turn) walker.place(out.turn.to, out.turn.yaw);
      for (const e of out.events ?? []) tell(e.type, e.type === 'points' ? { ...e, house: houseOf() } : e);
      knot();
    },
    knock: () => grounds.landmarks?.knock(),
  };
}
