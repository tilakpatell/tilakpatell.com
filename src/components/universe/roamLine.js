// The side that comes for a flown capital ship on the map (./capitalRoam.js), laid as a line by
// src/lib/capital/line.js's layLine at the ships' true lengths and widths, in place of two fixed
// slots on her beam. The line is kept in its own frame (across her bearing, toward her, up), so as she
// turns the line comes round with her; offsets are map units (metres × MAP_METRE). Pure, no three.js.
//
//   lineAgainst(ships, { seed, range }) → [{ kind, name, metres, beam, height, guide, lying, offset:
//     [across, toward, up] }]   ships: foeSide's ({ kind, metres, guns?, name? }); a kind layLine
//     refuses (no parts row, so no true beam) does not come, and nothing is put in its place.
//     lying: whether it lies across the bearing (broadside) or bow-on; range: metres
//   frameToward(from, to) → { across, toward, up }   the line's frame at `from` facing `to`, level
//   placeIn(laid, frame, guideAt) → { at: [x, y, z], yaw }   a ship's place and its map yaw (ship.js's:
//     forward is [−sin, −cos])

import { MAP_METRE } from '../../data/hulls';
import { beamOf, layLine } from '../../lib/capital/line';

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const canLay = (kind) => {
  try {
    return beamOf(kind) > 0;
  } catch {
    return false;
  }
};

export function lineAgainst(ships, { seed = '', range = 6000 } = {}) {
  const side = (ships ?? []).filter((s) => canLay(s.kind));
  if (!side.length) return [];
  const laid = layLine({ ships: side }, { at: [0, 0, 0], toward: [0, 0, -1], range, seed });
  return laid.map((s, i) => {
    const d = s.station;
    const lying = Math.abs(dot(s.heading, s.frame.across)) > 0.5;
    return { kind: s.kind, name: side[i].name ?? null, guns: side[i].guns ?? null, fire: side[i].fire ?? null, metres: s.metres, beam: s.beam, height: s.height, guide: s.guide, lying, sign: lying ? Math.sign(dot(s.heading, s.frame.across)) : 1, offset: [dot(d, s.frame.across), dot(d, s.frame.toward), dot(d, s.frame.up)].map((v) => v * MAP_METRE) };
  });
}

export function frameToward(from, to) {
  const t = unit([to[0] - from[0], 0, to[2] - from[2]]);
  return { toward: t, across: [-t[2], 0, t[0]], up: [0, 1, 0] };
}

export function placeIn(s, frame, guideAt) {
  const at = [0, 1, 2].map((k) => guideAt[k] + frame.across[k] * s.offset[0] + frame.toward[k] * s.offset[1] + frame.up[k] * s.offset[2]);
  const h = s.lying ? frame.across.map((v) => v * s.sign) : frame.toward;
  return { at, yaw: Math.atan2(-h[0], -h[2]) };
}

