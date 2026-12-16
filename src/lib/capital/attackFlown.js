// Capital ships coming for a flown capital ship outside a battle (the owner: "make it so capital ships
// attack vader not small squadrons too"): where each stands off, and when and from which of its guns it
// fires. Pure, no three. The map's scene owns the bodies and the bolts (the space-combat lane wires it);
// these rules are unit-free: whatever unit the scene's places and speeds are in, the answers are in it.
//
//   ATTACK: { range, reload, spread, speed, standOff }   range: how near the flown ship must be for a
//     foe to fire; reload: seconds between a foe's shots; spread: a shot's scatter as a share of the flown
//     ship's radius (a near miss now and then); speed: a heavy bolt's; standOff: the distance a foe keeps,
//     beam-on, as a share of `range`
//   standOffAt(foe, flown) → [x, y, z]   where a foe holds: on the flown ship's beam (the side the foe
//     is already on), at standOff × range from it, level with it
//   capitalAttack(foes, flown, dt, { rand = Math.random, attack = ATTACK }) → [shot]
//     foes: [{ id, at, guns?: [[x, y, z]], next? }] (guns: its mounts in the same space; none: its middle);
//     flown: { at, velocity, radius, side?: [x, y, z] the flown ship's beam (its right) }. Each foe within
//     range whose `next` has come fires one shot from the gun of its nearest the flown ship, led on where
//     it will be (lib/combat/aim.js's lead) and scattered by spread × radius; its `next` is moved on by
//     reload. shot: { by, from, dir (unit), speed }

import { lead } from '../combat/aim';

export const ATTACK = Object.freeze({ range: 6000, reload: 4, spread: 0.6, speed: 600, standOff: 0.6 });

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

export function standOffAt(foe, flown, attack = ATTACK) {
  const side = unit(flown.side ?? [1, 0, 0]);
  const rel = sub(foe.at, flown.at);
  const sign = rel[0] * side[0] + rel[1] * side[1] + rel[2] * side[2] < 0 ? -1 : 1;
  const d = attack.standOff * attack.range;
  return [flown.at[0] + side[0] * d * sign, flown.at[1], flown.at[2] + side[2] * d * sign];
}

export function capitalAttack(foes, flown, dt, { rand = Math.random, attack = ATTACK } = {}) {
  const shots = [];
  for (const foe of foes) {
    foe.wait = (foe.wait ?? 0) - Math.max(0, dt);
    if (len(sub(foe.at, flown.at)) > attack.range || foe.wait > 0) continue;
    const guns = foe.guns?.length ? foe.guns : [foe.at];
    let from = guns[0], best = Infinity;
    for (const g of guns) {
      const d = len(sub(g, flown.at));
      if (d < best) best = d, from = g;
    }
    const to = lead(flown.at, flown.velocity ?? [0, 0, 0], from, attack.speed);
    const r = (flown.radius ?? 0) * attack.spread;
    const aim = [to[0] + (rand() - 0.5) * 2 * r, to[1] + (rand() - 0.5) * 2 * r, to[2] + (rand() - 0.5) * 2 * r];
    shots.push({ by: foe.id, from: [...from], dir: unit(sub(aim, from)), speed: attack.speed });
    foe.wait = attack.reload;
  }
  return shots;
}
