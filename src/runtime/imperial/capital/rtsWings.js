// The plot’s wings carried out on battle.js’s own friends: which wing a friend is, what each order
// asks of its craft, and the plot’s hand on them while an order stands. Pure, no three.js; the plot’s
// state (./rtsRules.js’s) and the battle are changed in place, as battle.js changes its own.
//
//   wingOf(rts, friend) → wing id | null   the wing the launch wrote on it (friend.wing), else the launch
//     event that sent it (its kind, the wing table’s); null for a craft no wing owns
//   wingsOf(rts, battle) → { [wing id]: [friend] }
//   noteLaunch(rts, event)   a launch event read: its fighters are the wing of its kind
//   hold(friend), letGo(friend)   the plot’s hand on a craft: its role (#3477’s battle finds a craft
//     with a role a target of its own) put by while an order stands, and given back after
//   stepWings(rts, battle, pose, dt) → [event]   each standing order carried out:
//     attack   the craft sent at the target, battle.js closing and firing with their own bolts; once it is
//              gone, { type: 'order-done', wing, order: 'attack', target } and the craft are their own again
//     move     the wing flown to its waypoint (the ship’s frame, so it goes with her) in a vic astern of its
//              lead; { type: 'arrived', wing } once; there, a foe within WAYPOINT.guard of it is fought
//     escort   the wing round SCREEN’s ring; a fighter within SCREEN.guard of her is met, a capital left to the guns
//   releaseWings(rts, battle)   every order dropped, every craft its own again (the engagement lost)
//   flankAt(pose, target, n) → [x, y, z]   the n-th flanking waypoint round a target, the ship’s frame

import { FLANK, SCREEN, WAYPOINT } from './rtsTables';
import { fromShip, toShip } from './space';

const alive = (battle, id) => battle.foes.find((f) => f.id === id && f.hull > 0) ?? null;
const d3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export function wingOf(rts, friend) {
  if (!friend) return null;
  if (friend.wing && friend.wing in rts.wings) return friend.wing;
  return rts.launched[friend.id] ?? null;
}

export function wingsOf(rts, battle) {
  const out = Object.fromEntries(Object.keys(rts.wings).map((id) => [id, []]));
  for (const f of battle?.friends ?? []) {
    const w = wingOf(rts, f);
    if (w) out[w].push(f);
  }
  return out;
}

export function noteLaunch(rts, e) {
  const wing = Object.keys(rts.table).find((id) => rts.table[id]?.kind === e.kind);
  if (!wing) return;
  for (const id of e.fighters ?? []) rts.launched[id] = wing;
}

export function hold(f) {
  if (f.plot) return;
  f.plot = 'role' in f ? { role: f.role } : {};
  if ('role' in f) f.role = null;
}

export function letGo(f) {
  if (!f.plot) return;
  if ('role' in f.plot) f.role = f.plot.role;
  delete f.plot;
}

// a craft flown by the plot toward a point: at the wing’s speed, onto it once within a step
function fly(f, to, dt) {
  const d = [to[0] - f.at[0], to[1] - f.at[1], to[2] - f.at[2]];
  const n = Math.hypot(d[0], d[1], d[2]);
  const reach = WAYPOINT.speed * dt;
  const next = n <= reach ? [...to] : f.at.map((v, i) => v + (d[i] / n) * reach);
  f.velocity = dt > 0 ? next.map((v, i) => (v - f.at[i]) / dt) : [0, 0, 0];
  f.at = next;
}

// the slot of the i-th craft of a vic, the ship’s frame: the lead on the point, the rest astern of it, side by side in turn
function vic(at, i) {
  if (!i) return at;
  const rank = Math.ceil(i / 2), side = i % 2 ? 1 : -1, g = WAYPOINT.gap * 0.71 * rank;
  return [at[0] + side * g, at[1], at[2] + g];
}

// a craft engaged on a foe still within its guard keeps it (battle.js flies it); one whose foe is gone or drawn off is let go
function guarded(craft, battle, round, reach, pick) {
  const held = craft.map((f) => alive(battle, f.target)).find((f) => f && pick(f));
  if (held && d3(held.at, round) <= reach) return held;
  let best = null, bd = reach;
  for (const foe of battle.foes) {
    if (foe.hull <= 0 || !pick(foe)) continue;
    const d = d3(foe.at, round);
    if (d <= bd) bd = d, best = foe;
  }
  return best;
}

function attack(wing, order, craft, battle) {
  if (!alive(battle, order.targetId)) return { type: 'order-done', wing, order: 'attack', target: order.targetId };
  for (const f of craft) f.target = order.targetId;
  return null;
}

function move(wing, order, craft, battle, pose, dt) {
  const point = fromShip(pose, order.at);
  const foe = order.arrived ? guarded(craft, battle, point, WAYPOINT.guard, () => true) : null;
  if (foe) {
    for (const f of craft) f.target = foe.id;
    return null;
  }
  craft.forEach((f, i) => {
    f.target = null;
    fly(f, fromShip(pose, vic(order.at, i)), dt);
  });
  if (order.arrived || d3(craft[0].at, point) > 1e-6) return null;
  order.arrived = true;
  return { type: 'arrived', wing };
}

function escort(craft, battle, pose, dt, t) {
  const foe = guarded(craft, battle, pose.at, SCREEN.guard, (f) => f.small);
  craft.forEach((f, i) => {
    f.target = foe?.id ?? null;
    if (foe) return;
    const a = SCREEN.rate * t + (i / craft.length) * Math.PI * 2;
    fly(f, fromShip(pose, [Math.cos(a) * SCREEN.r, SCREEN.lift, Math.sin(a) * SCREEN.r]), dt);
  });
}

export function stepWings(rts, battle, pose, dt) {
  const events = [];
  const all = wingsOf(rts, battle);
  for (const [wing, order] of Object.entries(rts.wings)) {
    if (!order) continue;
    const craft = all[wing];
    if (!craft.length) {
      rts.wings[wing] = null;
      continue;
    }
    for (const f of craft) hold(f);
    let e = null;
    if (order.type === 'attack') e = attack(wing, order, craft, battle);
    else if (order.type === 'move') e = move(wing, order, craft, battle, pose, dt);
    else escort(craft, battle, pose, dt, rts.elapsed);
    if (!e) continue;
    events.push(e);
    if (e.type !== 'order-done') continue;
    rts.wings[wing] = null;
    for (const f of craft) letGo(f);
  }
  return events;
}

export function releaseWings(rts, battle) {
  for (const wing of Object.keys(rts.wings)) rts.wings[wing] = null;
  for (const f of battle?.friends ?? []) letGo(f);
}

export function flankAt(pose, target, n) {
  const p = toShip(pose, target);
  // (from her beam as the ship sees her, a quarter round each press)
  const a = Math.atan2(p[2], p[0]) + Math.PI / 2 + n * FLANK.step;
  return [p[0] + Math.cos(a) * FLANK.off, p[1], p[2] + Math.sin(a) * FLANK.off];
}
