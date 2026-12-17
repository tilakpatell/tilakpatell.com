// What the UI reads of a station's mouth: one read-only face over the run in's own rule, in the shape of
// lib/capital/reading.js's bay.landing (a meter is { value, max }, or { value, min } where the rule asks for more;
// a state is one name from STATES). For any station: a home station's mouth (homeBays.js's mouthAt and
// homeBerth) or a generated one's (stationKit.js's mouthOf), both { at, face, r, shape? } in the map's frame.
// Pure, no three.js, no React; it works nothing out that the rule does not (homeBays.js's fliesIn and FLY_IN),
// and changes nothing it reads. Its test holds “in” to fliesIn over a grid of ships.
//
//   STATES: what the run in reads, one of: 'in' (flown in by hand, the scene lands it), else the first test it
//     fails, in the rule's order: 'slow' (not moving), 'behind' (past the mouth's face), 'far' (further out than
//     the mouth's reach), 'wide' (off its axis), 'angle' (nose not in along it)
//   readMouth({ mouth, ship, nose }) → null | {
//     state,
//     out: { value, max }     metres out along the mouth's face (negative behind it), the most it is read from
//     off: { value, max }     metres off its axis
//     angle: { value, max }   radians between the nose and straight in
//     speed: { value, min }   metres a second (the ship's, either way), the least it is read at
//     size: { width, height } metres: a station hull's door from its tunnel, any other mouth its reach's disc }
//     ship: { x, y, z, speed } (map units, units a second); nose: a unit vector

import { FLY_IN } from './homeBays';
import { METRE } from '../foot';

export const STATES = Object.freeze(['in', 'slow', 'behind', 'far', 'wide', 'angle']);

function sizeOf(mouth) {
  const t = mouth.shape?.tunnel?.[0];
  if (t) return { width: ((t.a1 - t.a0) * mouth.shape.s) / METRE, height: ((t.y1 - t.y0) * mouth.shape.s) / METRE };
  return { width: (2 * mouth.r) / METRE, height: (2 * mouth.r) / METRE };
}

export function readMouth({ mouth = null, ship = null, nose = [0, 0, -1] } = {}) {
  if (!mouth || !ship) return null;
  const f = mouth.face;
  const d = [ship.x - mouth.at[0], ship.y - mouth.at[1], ship.z - mouth.at[2]];
  const out = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
  const off = Math.hypot(d[0] - f[0] * out, d[1] - f[1] * out, d[2] - f[2] * out);
  const inward = -(nose[0] * f[0] + nose[1] * f[1] + nose[2] * f[2]);
  const speed = Math.abs(ship.speed ?? 0);
  const ahead = mouth.r * FLY_IN.ahead;
  const reach = mouth.r * FLY_IN.reach;
  // (the rule's tests in its own order, as fliesIn makes them)
  const state = !(speed > FLY_IN.speed) ? 'slow' : out < 0 ? 'behind' : out > ahead ? 'far' : off > reach ? 'wide' : inward < FLY_IN.nose ? 'angle' : 'in';
  return {
    state,
    out: { value: out / METRE, max: ahead / METRE },
    off: { value: off / METRE, max: reach / METRE },
    angle: { value: Math.acos(Math.max(-1, Math.min(1, inward))), max: Math.acos(FLY_IN.nose) },
    speed: { value: speed / METRE, min: FLY_IN.speed / METRE },
    size: sizeOf(mouth),
  };
}
