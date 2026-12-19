// What the HUD reads of the plot: its state in plain values (a meter as a number with its greatest, a
// state from a closed list, a refusal as a code), frozen, and the same object until something it shows
// has changed, so a HUD that keeps it in a ref repaints only on a change and React commits nothing a
// frame. It says no effect no rule applies: the reactor’s routing is not in it until a rule reads it. Pure.
//
//   rtsHudSnapshot(rts, battle, watch) → snapshot   watch: the tour’s watch ({ ship(), pose }), or the ship’s
//     state alone (then where the focus lies is not said), or null
//     { wave, status, elapsed (whole seconds), score, kills, hostiles: { capitals, fighters }, maneuver,
//       selected, focus: { id, kind, name, subsystem, subsystems, hull, shields, guns: { now, max },
//       range (metres), bearing (degrees from the bow, to starboard) } | null,
//       wings: [{ id, craft, order, target }], abilities: { queued: [id], last }, last, key }

import { foeById, gunWorks } from './battle';
import { subsystemsOn } from './rtsHelm';
import { wingsOf } from './rtsWings';
import { toShip } from './space';

const kept = new WeakMap();

const deep = (o) => {
  for (const v of Object.values(o)) if (v && typeof v === 'object' && !Object.isFrozen(v)) deep(v);
  return Object.freeze(o);
};

function focusOf(rts, battle, pose) {
  const foe = rts.focus ? foeById(battle, rts.focus.foeId) : null;
  if (!foe) return null;
  const p = pose ? toShip(pose, foe.at) : null;
  const guns = foe.guns ?? [];
  return {
    id: foe.id,
    kind: foe.kind,
    name: foe.name ?? null,
    subsystem: rts.focus.subsystem,
    subsystems: subsystemsOn(foe),
    hull: { now: Math.round(foe.hull), max: foe.hullMax ?? foe.hull },
    shields: { now: Math.round(foe.shields), max: foe.shieldsMax ?? foe.shields },
    guns: { now: guns.filter((_, i) => gunWorks(foe, i)).length, max: guns.length },
    range: p ? Math.round(Math.hypot(p[0], p[1], p[2])) : null,
    bearing: p ? Math.round(((Math.atan2(p[0], -p[2]) * 180) / Math.PI + 360) % 360) % 360 : null,
  };
}

export function rtsHudSnapshot(rts, battle, watch) {
  const pose = typeof watch?.ship === 'function' ? watch.pose ?? null : null;
  const foes = (battle?.foes ?? []).filter((f) => f.hull > 0);
  const craft = wingsOf(rts, battle);
  const snap = {
    wave: rts.wave,
    status: rts.status,
    elapsed: Math.floor(rts.elapsed),
    score: rts.score,
    kills: { ...rts.kills },
    hostiles: { capitals: foes.filter((f) => !f.small).length, fighters: foes.filter((f) => f.small).length },
    maneuver: rts.maneuver,
    selected: rts.selected ? { ...rts.selected } : null,
    focus: battle ? focusOf(rts, battle, pose) : null,
    wings: Object.keys(rts.wings).map((id) => ({ id, craft: craft[id].length, order: rts.wings[id]?.type ?? null, target: rts.wings[id]?.targetId ?? null })),
    abilities: { queued: rts.abilities.queue.map((a) => a.id), last: rts.abilities.last ? { ...rts.abilities.last } : null },
    last: rts.last ? { ...rts.last } : null,
  };
  const key = JSON.stringify(snap);
  const was = kept.get(rts);
  if (was?.key === key) return was.snap;
  const out = deep({ ...snap, key });
  kept.set(rts, { key, snap: out });
  return out;
}
