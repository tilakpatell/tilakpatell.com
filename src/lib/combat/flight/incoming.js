// A missile on you (lane 2, slice 6: docs/superpowers/specs/2026-12-13-lane-2-targeting-and-weapons-design.md): the
// enemy's seeker held to the rule yours is (ordnance.js), and what the HUD and the warning tone read of the
// missiles after you, for both maps. Pure: the hunters' rules step each missile's seeker, the scenes hand the list
// to the HUD's frame and the tone.
//
//   SEEKER                         its grace (yours, ORDNANCE.grace): out of its sight longer, it has lost you
//   seekerStep(m, sees, dt) → 'sees' | 'blind' | 'shaken' | 'lost'   a missile's seeker, a step: `sees`, you are
//                                  inside its sight this step. Blind past the grace, it lets go for good (m.seek = 0,
//                                  it flies on straight): 'shaken' the step it does, 'lost' every step after
//   incomingOf(shots, out) → out   of a scene's hunters' shots, the missiles still after you (on, a missile, its
//                                  seeker on you, at you, not someone else), into `out` (kept, written over)
//   nearestOf(list, s) → { at, dist } | null   the nearest of the missiles after you (`list`: { x, y, z }, the
//                                  hunters' `incoming`), from the ship `s`
//   WARN_TONE, warnStep(mem, dist, dt) → Hz | 0   the warning's beat: a beep now and then, quicker as it closes
//   hitAngle(s, at) → radians   where a hit came from, round the reticle in the ship's own frame: 0 ahead (the
//                                  top), growing clockwise, π/2 its right, π behind (the foot); its heading, pitch
//                                  and bank (orient.js), so banked, a hit from above is at its side (a hit from
//                                  straight over or under the ship's own back or belly: ahead). HIT_ARC: how long the arc shows
//   INCOMING   the HUD's words: the warning, what to do about it now (a warning someone can't act on is noise), and
//              the word once it's thrown off, said in the warning's place for SHAKEN_FOR seconds

import { NOSE, RIGHT, fromAngles, rotate } from '../../flight/orient';
import { ORDNANCE } from './ordnance';

export const SEEKER = { grace: ORDNANCE.grace };
// (the act is the one that works: boosting away from a missile as it comes, it burns out before it closes, 2 of 140
// landing in the hunters' own fights against 150 of 160 left to fly on; a hard break close in throws a few, most land:
// docs/superpowers/evidence/map-flight/README.md, “A missile on you”)
export const INCOMING = { warn: 'Missile', act: 'Break hard or boost away', shaken: 'Missile shaken off' };
export const HIT_ARC = 1.2; // seconds the arc round the reticle shows a hit's side (K/frame.js)

// Chaff/flare countermeasures: 3 charges, 18 s recharge per charge, spoofing active seekers within range/cone
export const COUNTERMEASURE = Object.freeze({
  charges: 3,
  recharge: 18,
  cooldown: 1.0,
  range: 26,
  cone: -0.35, // cos(~110° off rear): wide rear/beam aspect coverage around the drifting decoy cloud
  life: 2.2,
});

export function createCountermeasures({
  charges = COUNTERMEASURE.charges,
  recharge = COUNTERMEASURE.recharge,
  cooldown = COUNTERMEASURE.cooldown,
} = {}) {
  return {
    charges,
    maxCharges: charges,
    recharge,
    cooldown,
    rechargeT: 0,
    cool: 0,
    active: [],
    used: 0,
  };
}

export function stepCountermeasures(state, dt) {
  if (!state || !(dt > 0)) return state;
  if (state.cool > 0) state.cool = Math.max(0, state.cool - dt);
  const max = state.maxCharges ?? COUNTERMEASURE.charges;
  const period = state.recharge ?? COUNTERMEASURE.recharge;
  if (state.charges < max && period > 0) {
    state.rechargeT = (state.rechargeT || 0) + dt;
    while (state.rechargeT >= period && state.charges < max) {
      state.rechargeT -= period;
      state.charges += 1;
    }
    if (state.charges >= max) state.rechargeT = 0;
  } else {
    state.rechargeT = 0;
  }
  const active = state.active;
  if (active?.length) {
    for (let i = active.length - 1; i >= 0; i--) {
      const d = active[i];
      d.life -= dt;
      if (d.life <= 0) {
        active.splice(i, 1);
        continue;
      }
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.z += d.vz * dt;
    }
  }
  return state;
}

export function deployCountermeasure(state, shipPos, shipVel = null, missiles = null) {
  const result = { deployed: false, decoy: null, spoofed: [] };
  if (!state || !shipPos || !(state.charges > 0) || (state.cool || 0) > 0) return result;
  const vx = shipVel ? (Array.isArray(shipVel) ? shipVel[0] : shipVel.x || 0) : 0;
  const vy = shipVel ? (Array.isArray(shipVel) ? shipVel[1] : shipVel.y || 0) : 0;
  const vz = shipVel ? (Array.isArray(shipVel) ? shipVel[2] : shipVel.z || 0) : 0;
  const spd = Math.sqrt(vx * vx + vy * vy + vz * vz);
  const bx = spd > 1e-4 ? -vx / spd : 0;
  const by = spd > 1e-4 ? -vy / spd : 0;
  const bz = spd > 1e-4 ? -vz / spd : 1;
  state.charges -= 1;
  state.cool = state.cooldown ?? COUNTERMEASURE.cooldown;
  state.used = (state.used || 0) + 1;
  const decoy = {
    x: shipPos.x + bx * 1.4,
    y: shipPos.y + by * 1.4,
    z: shipPos.z + bz * 1.4,
    vx: vx * 0.35 + bx * 1.5,
    vy: vy * 0.35 + by * 1.5 - 0.3,
    vz: vz * 0.35 + bz * 1.5,
    life: COUNTERMEASURE.life,
  };
  (state.active ??= []).push(decoy);
  result.deployed = true;
  result.decoy = decoy;
  if (missiles?.length) {
    const r2 = COUNTERMEASURE.range * COUNTERMEASURE.range;
    for (let i = 0; i < missiles.length; i++) {
      const m = missiles[i];
      if (!m || !m.on || !m.missile || !m.seek || m.at !== 'you') continue;
      const dx = m.x - shipPos.x;
      const dy = m.y - shipPos.y;
      const dz = m.z - shipPos.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > r2) continue;
      const d = Math.sqrt(d2) || 1;
      // Wide rear/side aspect match against the ship's aft hemisphere, or very close proximity spoof
      const aftDot = (dx * bx + dy * by + dz * bz) / d;
      if (d > 8 && aftDot < COUNTERMEASURE.cone) continue;
      m.seek = 0;
      m.lost = SEEKER.grace + 1;
      m.spoofed = true;
      result.spoofed.push(m);
    }
  }
  return result;
}
// (in the ship's whole orientation, its heading, pitch and bank, lib/flight/orient.js's: banked or pitched, a hit is on
// the side it is to the ship, not to its heading alone, lane 2's slice 10; level, the heading's numbers exactly)
export function hitAngle(s, at) {
  const q = fromAngles(s.heading || 0, s.pitch || 0, s.bank || 0);
  const d = [at.x - s.x, at.y - s.y, at.z - s.z];
  const nose = rotate(q, NOSE);
  const side = rotate(q, RIGHT);
  const ahead = d[0] * nose[0] + d[1] * nose[1] + d[2] * nose[2];
  const right = d[0] * side[0] + d[1] * side[1] + d[2] * side[2];
  return Math.abs(ahead) + Math.abs(right) < 1e-9 ? 0 : Math.atan2(right, ahead);
}
export const SHAKEN_FOR = 2; // seconds the HUD's warning says it's shaken off, in its place (not a note another can cover)

export function seekerStep(m, sees, dt) {
  if (!m.seek) return 'lost';
  if (sees) {
    m.lost = 0;
    return 'sees';
  }
  m.lost = (m.lost || 0) + dt;
  if (m.lost <= SEEKER.grace) return 'blind';
  m.seek = 0;
  return 'shaken';
}

export function incomingOf(shots, out) {
  out.length = 0;
  for (const m of shots) if (m.on && m.missile && m.seek && m.at === 'you') out.push(m);
  return out;
}

const near = { at: null, dist: 0 };
export function nearestOf(list, s) {
  if (!s || !list?.length) return null;
  let best = null;
  let d2 = Infinity;
  for (const m of list) {
    const dx = m.x - s.x;
    const dy = m.y - s.y;
    const dz = m.z - s.z;
    const k = dx * dx + dy * dy + dz * dz;
    if (k < d2) {
      d2 = k;
      best = m;
    }
  }
  near.at = best;
  near.dist = Math.sqrt(d2);
  return near;
}

// a beep at 960 Hz every 0.55 s far out (FAR map units or more), every 0.14 s close in (NEAR or less)
export const WARN_TONE = { hz: 960, slow: 0.55, quick: 0.14, far: 26, near: 4 };
export function warnStep(mem, dist, dt) {
  if (dist == null) {
    mem.next = 0;
    return 0;
  }
  mem.next -= dt;
  if (mem.next > 0) return 0;
  const k = Math.min(1, Math.max(0, (dist - WARN_TONE.near) / (WARN_TONE.far - WARN_TONE.near)));
  mem.next = WARN_TONE.quick + (WARN_TONE.slow - WARN_TONE.quick) * k;
  return WARN_TONE.hz;
}
