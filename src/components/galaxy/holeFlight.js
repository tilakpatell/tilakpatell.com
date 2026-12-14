// A galaxy black hole's hold on the ship, a frame at a time: the universe
// map's (universe/shared/holes.js), as its scene plays it for the Maw. Its
// pull (maw.js's pullAt) drawing the ship in and round with its disk, the
// hum of it swelling, the ship shaking in its grip, the crew's word the first
// time it has you in a visit (the galaxy's own, by its name: lines.js's
// events), past the point of no return the fall; and breaking free, felt as
// the map feels it (escape.js: the lens, the shake, the glare, the fling).
// Pure but for the hum it's handed, so it's tested in Node: the scene steps
// it after the ship's own step, and starts the fall when it says.
//
// createHoleFlight({ hum }) → { set(hole | null), step(ship, dt, { off }) →
//   { ship (where it's drawn to), k (how hard it has you, 0 … 1), fall (the
//   well, past its point of no return) | null, events, fov, shake, flare },
//   stop() }
//   hum: a sound with set(k) and stop() (wellSound), made the first time one has you
//   off: nothing pulls (mid-jump, crashed): its grip let go, its hum dying
//   events: { type: 'event', id: hole.id } the first time it has you hard;
//     { type: 'breakFree', kind } as you tear loose (escape.js's kinds)
//
// And a jump fired in its grip, as the map plays it (escape.js's strainFor,
// strainFeel): the drive strains against it first, its pull still on you, then
// it's torn out. strainStart(k) → { k, age, secs } | null (held too weakly to
// strain); strainStep(strain, dt) → { feel: { fov, shake, flare }, done }

import { captured, createEscape, pullAt, strainFeel, strainFor } from '../universe/shared/holes';

export const HELD = { said: 0.3, shake: [0.2, 0.55] }; // (the map's: said once it has you this hard; the shake from here, this much at its worst)

const NONE = { set() {}, stop() {} };

export const STRAIN = 'The hyperdrive’s fighting the well…'; // (the crew's note as it strains: the map's words.js's SIGNS.strain)
export const strainStart = (k) => (strainFor(k) > 0 ? { k, age: 0, secs: strainFor(k) } : null);
export function strainStep(strain, dt) {
  strain.age += dt;
  return { feel: strainFeel(strain.k, strain.age), done: strain.age >= strain.secs };
}

export function createHoleFlight({ hum = () => NONE } = {}) {
  let hole = null;
  let said = false;
  let sound = null;
  let escape = createEscape();
  const quiet = (ship, dt) => {
    escape.step(null, ship ? [ship.x, ship.y, ship.z] : [0, 0, 0], dt);
    sound?.set(0);
    const f = escape.feel();
    return { ship, k: 0, fall: null, events: [], fov: f.fov, shake: f.shake, flare: f.flare };
  };
  return {
    set(h) {
      if (h === hole) return;
      hole = h;
      said = false;
      escape = createEscape();
      sound?.set(0);
    },
    step(ship, dt, { off = false } = {}) {
      if (!hole || !ship || off) return quiet(ship, dt);
      const events = [];
      const g = pullAt(ship.x, ship.y, ship.z, hole.well);
      let s = ship;
      let shake = 0;
      if (g) {
        s = { ...s, x: s.x + g.v[0] * dt, y: s.y + g.v[1] * dt, z: s.z + g.v[2] * dt };
        if (!said && g.k > HELD.said) {
          said = true;
          events.push({ type: 'event', id: hole.id });
        }
        if (!sound) sound = hum();
        sound.set(g.k);
        shake = Math.max(0, g.k - HELD.shake[0]) * HELD.shake[1];
        if (captured(s.x, s.y, s.z, hole.well)) return { ship: s, k: g.k, fall: hole.well, events, fov: 0, shake, flare: 1 };
      } else sound?.set(0);
      const freed = escape.step(g, [s.x, s.y, s.z], dt);
      if (freed) events.push({ type: 'breakFree', kind: freed.kind });
      const f = escape.feel();
      if (f.fling) s = { ...s, x: s.x + f.way[0] * f.fling * dt, y: s.y + f.way[1] * f.fling * dt, z: s.z + f.way[2] * f.fling * dt };
      return { ship: s, k: g?.k ?? 0, fall: null, events, fov: f.fov, shake: Math.max(shake, f.shake), flare: f.flare };
    },
    stop() {
      sound?.stop();
      sound = null;
    },
  };
}
