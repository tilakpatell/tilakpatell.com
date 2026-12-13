// Black holes take more than you (maw.js): whatever else flies near one, the
// hunters after you and the ones in someone else's fight, feels its pull as
// your ship does, carried in and round with its disk. It flies on, fighting
// it; but past the point of no return it falls, spiralling in, stretched out
// along the way it goes, reddening and fading at the horizon, as yours would
// (maw.js's fallAt). Lead them in close to the edge and it takes them.
//
// Pure numbers, so it's tested in Node: hunterRules.js moves its hunters by
// it, hunters.js draws one falling.
//
// pullFrom(wells) → wellAt(x, y, z): the strongest pull there, the Maw's or
//   one of `wells()`' (the generated universe's black holes, maw.js's
//   wellOf), as maw.js's pullAt gives it, or null
// wellStep(body, wellAt, dt) → what became of `body` ({ pos, vel, prev? },
//   each { x, y, z }), moved in place:
//   null: no well has it, fly on; 'pulled': carried a little in, fly on;
//   'falling': it has it, nothing to do but be drawn (body.falling: maw.js's
//   fallAt, { at, dir, stretch, glow, red, held, gone }, and its age);
//   'gone': through, take it away
// fallShape(falling) → { shrink, stretch }: how a falling one is drawn,
//   its size (1 … 0 as it fades at the horizon) and how drawn out along its
//   nose (1 … 5)

import { captured, fallAt, pullAt, startFall } from './maw';

export function pullFrom(wells = () => []) {
  return (x, y, z) => {
    let g = pullAt(x, y, z);
    if (g) return g;
    for (const w of wells()) {
      const p = pullAt(x, y, z, w);
      if (p && (!g || p.k > g.k)) g = p;
    }
    return g;
  };
}

export function wellStep(body, wellAt, dt) {
  const { pos, vel } = body;
  const f = body.falling;
  if (f) {
    f.age += dt;
    const now = fallAt(f.fall, f.age);
    Object.assign(f, now);
    // (its nose along the way it's going, at the pace it's going it)
    const k = dt > 0 ? 1 / dt : 0;
    vel.x = (now.at[0] - pos.x) * k;
    vel.y = (now.at[1] - pos.y) * k;
    vel.z = (now.at[2] - pos.z) * k;
    pos.x = now.at[0];
    pos.y = now.at[1];
    pos.z = now.at[2];
    return now.gone ? 'gone' : 'falling';
  }
  const g = wellAt(pos.x, pos.y, pos.z);
  if (!g) return null;
  pos.x += g.v[0] * dt;
  pos.y += g.v[1] * dt;
  pos.z += g.v[2] * dt;
  if (!captured(pos.x, pos.y, pos.z, g.well)) return 'pulled';
  const at = [pos.x, pos.y, pos.z];
  const fall = startFall(at, at, g.well);
  body.falling = { fall, age: 0, ...fallAt(fall, 0) };
  return 'falling';
}

export function fallShape(falling) {
  if (!falling) return null;
  return { shrink: 0.2 + 0.8 * falling.glow, stretch: 1 + falling.stretch * 4 };
}
