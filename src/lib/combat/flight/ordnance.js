// The missile lock (lane 2, slice 5: docs/superpowers/specs/2026-12-13-lane-2-targeting-and-weapons-design.md): the ordnance line's
// own lock on the guns' target, for both maps. While the heavy line is the one in hand and the guns
// hold a target that isn't a friend, the lock acquires as long as the target sits inside a cone
// narrower than the guns' (ORDNANCE.cone), for the weapon's acquire time; then it is locked, held
// through a grace outside the cone, and broken past it, or when the target goes. A round homes only
// on a full lock; without one it flies straight (ORDNANCE.dumb: today's at-once homing is the line
// to undo). Pure: the scenes step it each frame and read it as they launch, the HUD draws its fill.
//
//   ORDNANCE                      the cone, the grace, dumb-fire, what makes a target big
//   acquireOf(w, target) → s      a weapon's acquire time on a target (its `acquire`: [short, long]
//                                 seconds, the short for a capital's part, a big target); null for a
//                                 round that doesn't home (the seismic charge)
//   createMissileLock() → m       { id, t, need, state: 'none' | 'acquiring' | 'locked', out, fill }
//   stepMissileLock(m, sight, dt) → m.state, changed in place; `sight`: { id, off, dist, alive,
//                                 need } this frame (id null: nothing to lock: no lock, the heavy line
//                                 not in hand, or a friend), `off` radians off the nose
//   stepLauncher(m, s, w, target, dt) → m.state   the scenes' frame: the lock stepped on the guns'
//                                 `target` (state.lockTarget) for the weapon in hand `w`, from the ship
//                                 `s` ({ x, y, z, heading, pitch }); nothing made a frame
//   LOCK_TONE, toneStep(m, mem, dt) → the lock's sound this frame, from `mem` ({ next: 0 }, the
//                                 caller's): { beep: Hz | 0, held, note: the held one's Hz }: while acquiring a beep, quicker and
//                                 higher as it fills (rising); locked, a held note; else nothing
//   homingId(m, lockId) → id | null   what a round launched now homes on: the lock's target when
//                                 locked on it; else nothing (dumb-fire), or, with ORDNANCE.dumb off,
//                                 the guns' lock as before

import { AIM, nose, sideOf } from './targeting';

export const ORDNANCE = {
  dumb: true, // without a full lock the heavy line flies straight (false: it homes on the guns' lock at once, as it did)
  cone: 0.2, // radians off the nose the target must sit inside to acquire (about 11°; the guns pick up at AIM.cone, 29°)
  grace: 0.6, // seconds a full lock holds with its target outside the cone, before it breaks
  big: 3, // a target this size (map units) or more locks at its weapon's short end, as a capital's part does
};

// a target a launcher finds at once: a capital's part, a siege's, or anything as big
const isBig = (t) => Boolean(t && (t.kind === 'capital' || t.capital || t.siegePart !== undefined || (t.size ?? 0) >= ORDNANCE.big));

export function acquireOf(w, target) {
  const a = w?.acquire;
  if (!w?.homing || !a) return null;
  return isBig(target) ? a[0] : a[1];
}

export function createMissileLock() {
  return { id: null, t: 0, need: 0, state: 'none', out: 0, fill: 0, flew: false }; // (flew: the scenes' own mark, a frame it was stepped)
}

const reset = (m, id = null, need = 0) => {
  m.id = id;
  m.t = 0;
  m.need = need;
  m.out = 0;
  m.fill = 0;
  m.state = id == null ? 'none' : 'acquiring';
  return m.state;
};

export function stepMissileLock(m, sight, dt) {
  const id = sight && sight.alive !== false && sight.need ? sight.id : null;
  if (id == null) return reset(m);
  if (id !== m.id) reset(m, id, sight.need);
  m.need = sight.need; // (the weapon in hand, its time on this target: a line swapped mid-acquire keeps what's gathered)
  const inside = sight.off <= ORDNANCE.cone && (sight.dist ?? 0) <= AIM.range;
  if (m.state === 'locked') {
    m.out = inside ? 0 : m.out + dt;
    if (m.out > ORDNANCE.grace) reset(m, id, sight.need); // (broken: acquiring again from nothing, once it's back in the cone)
    else return m.state;
  }
  // acquiring: the time inside the cone, from nothing again whenever the target slips out of it
  m.t = inside ? m.t + dt : 0;
  if (m.t >= m.need) {
    m.t = m.need;
    m.state = 'locked';
    m.out = 0;
  }
  m.fill = m.need > 0 ? Math.min(1, m.t / m.need) : 0;
  return m.state;
}

export function homingId(m, lockId) {
  if (m.state === 'locked' && m.id != null && m.id === lockId) return m.id;
  return ORDNANCE.dumb ? null : (lockId ?? null);
}

// (the scenes' frame: what stepMissileLock is handed, kept and written over)
const seen = { id: null, off: 0, dist: 0, alive: true, need: 0 };
const fwd = [0, 0, 0];
export function stepLauncher(m, s, w, target, dt) {
  const need = s && target?.at && sideOf(target) !== 'friend' ? acquireOf(w, target) : null;
  if (need == null) return stepMissileLock(m, null, dt);
  nose(s, fwd);
  const dx = target.at.x - s.x;
  const dy = target.at.y - s.y;
  const dz = target.at.z - s.z;
  const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const cos = dist < 1e-6 ? 1 : (dx * fwd[0] + dy * fwd[1] + dz * fwd[2]) / dist;
  seen.id = target.id;
  seen.off = Math.acos(Math.max(-1, Math.min(1, cos)));
  seen.dist = dist;
  seen.alive = target.alive !== false;
  seen.need = need;
  return stepMissileLock(m, seen, dt);
}

// the lock's sound: acquiring, beeps from every 0.26 s at 820 Hz to every 0.08 s at 1320 as it fills; locked, a
// note held at 1480 Hz (sounds.js plays it, through the master volume and the mute, as every sound)
export const LOCK_TONE = { slow: 0.26, quick: 0.08, low: 820, high: 1320, held: 1480 };
const tone = { beep: 0, held: false, note: LOCK_TONE.held };
export function toneStep(m, mem, dt) {
  tone.beep = 0;
  tone.held = m.state === 'locked';
  if (m.state !== 'acquiring') {
    mem.next = 0;
    return tone;
  }
  mem.next -= dt;
  if (mem.next <= 0) {
    tone.beep = LOCK_TONE.low + (LOCK_TONE.high - LOCK_TONE.low) * m.fill;
    mem.next = LOCK_TONE.slow + (LOCK_TONE.quick - LOCK_TONE.slow) * m.fill;
  }
  return tone;
}
