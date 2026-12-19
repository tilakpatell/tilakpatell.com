// What the plot asks of the flagship herself: her batteries laid on the focused ship (or on that ship’s
// guns, one after another), and the helm’s course for the manoeuvre chosen. Orders only, in
// lib/capital/orders.js’s shape, for the watch to give from her command station: the plot never moves
// her or fires a gun. Pure.
//
//   courseFor(mode, { pose, target, t }) → { yaw, pitch, throttle } | null   (null for no manoeuvre)
//     each a quarter step, so the course changes only when the helm must (no order a frame); the pitch
//     brings her level whatever the mode (a ship of the line does not climb at her foe)
//     hold: all stop; advance: the bow onto `target`, full ahead, all stop once within MANEUVERS.advance.close;
//     broadside: the nearer beam brought onto her, starboard when she is dead ahead or astern; evasive:
//     the helm hard over and back, MANEUVERS.evasive.weave seconds a tack (`t`: the engagement’s clock)
//   shipOrders(rts, battle, ship, pose) → [order]   one thought: { type: 'target', id, part? } where the
//     ship’s target is not the focus’s, { type: 'course', yaw, pitch, throttle } where her course is not the
//     manoeuvre’s. A target the ship took by other keys (the command station’s own) becomes the focus;
//     with the turrets named, a gun out moves her onto the next, and none left the whole ship again.
//   subsystemsOn(foe) → [subsystem id]   what of hers the guns can be laid on: her hull, and her turrets while
//     one of her guns works (battle.js knows no shield generator or drive of a foe’s yet: a Wave 2 change there)

import { foeById, gunWorks } from './battle';
import { MANEUVERS } from './rtsTables';
import { toShip } from './space';

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
// a quarter step of the wheel for an error of `full` radians or more (+0: never a negative nought)
const quarter = (x) => Math.round(clamp(x, -1, 1) * 4) / 4 + 0;
const YAW_FULL = 0.4;
const PITCH_FULL = 0.2;

export function courseFor(mode, { pose, target = null, t = 0 } = {}) {
  const m = MANEUVERS[mode];
  if (!m) return null;
  const pitch = quarter(-(pose?.pitch ?? 0) / PITCH_FULL);
  const p = target && pose ? toShip(pose, target) : null;
  // (her bearing from the bow, starboard positive)
  const b = p ? Math.atan2(p[0], -p[2]) : 0;
  if (mode === 'hold') return { yaw: 0, pitch, throttle: 0 };
  if (mode === 'evasive') return { yaw: Math.floor(t / m.weave) % 2 ? -1 : 1, pitch, throttle: m.throttle };
  if (mode === 'advance') {
    const close = p && Math.hypot(p[0], p[1], p[2]) < m.close;
    return { yaw: quarter(b / YAW_FULL), pitch, throttle: close ? 0 : m.throttle };
  }
  if (!p) return { yaw: 0, pitch, throttle: 0 };
  const beam = b >= 0 ? Math.PI / 2 : -Math.PI / 2;
  return { yaw: quarter((b - beam) / YAW_FULL), pitch, throttle: m.throttle };
}

export const subsystemsOn = (foe) => ((foe?.guns ?? []).some((_, i) => gunWorks(foe, i)) ? ['hull', 'turrets'] : ['hull']);

const focusKey = (f) => (f ? `${f.foeId}|${f.subsystem}` : '');
const shipKey = (t) => `${t.id ?? ''}|${t.part ?? ''}`;
const GUN = /^gun:(\d+)$/;

// where the focus asks her batteries to be laid: { id, part }
function wanted(rts, battle, now) {
  const f = rts.focus;
  if (!f) return { id: null, part: null };
  if (f.subsystem !== 'turrets') return { id: f.foeId, part: null };
  const foe = foeById(battle, f.foeId);
  const live = (foe?.guns ?? []).map((_, i) => i).filter((i) => gunWorks(foe, i));
  if (!live.length) {
    rts.focus = { foeId: f.foeId, subsystem: 'hull' };
    return { id: f.foeId, part: null };
  }
  const held = now.id === f.foeId && GUN.exec(now.part ?? '');
  const part = held && live.includes(Number(held[1])) ? Number(held[1]) : live[0];
  return { id: f.foeId, part: `gun:${part}` };
}

export function shipOrders(rts, battle, ship, pose) {
  const out = [];
  const now = { id: ship.target ?? null, part: ship.targetPart ?? null };
  // (the ship laid elsewhere by other keys while the plot asked nothing new: hers is the focus now)
  if (focusKey(rts.focus) === rts.sync.focus && shipKey(now) !== rts.sync.ship) {
    rts.focus = now.id == null ? null : { foeId: now.id, subsystem: GUN.test(now.part ?? '') ? 'turrets' : 'hull' };
  }
  const want = wanted(rts, battle, now);
  if (shipKey(want) !== shipKey(now)) out.push(want.part ? { type: 'target', id: want.id, part: want.part } : { type: 'target', id: want.id });
  rts.sync = { focus: focusKey(rts.focus), ship: shipKey(want) };
  const foe = rts.focus ? foeById(battle, rts.focus.foeId) : null;
  const c = courseFor(rts.maneuver, { pose, target: foe?.at ?? null, t: rts.elapsed });
  const was = ship.course ?? {};
  if (c && (c.yaw !== was.yaw || c.pitch !== was.pitch || c.throttle !== was.throttle)) out.push({ type: 'course', ...c });
  return out;
}
