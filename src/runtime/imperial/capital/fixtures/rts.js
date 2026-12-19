// The bridge hologram’s plot under test (../rtsRules.test.js and its siblings): a small fleet on battle.js,
// a wing as #3477’s launch leaves it, the ship’s state where no watch is by, and a run of the plot’s steps.

import { addFoe, addFriend, createBattle, nearest, stepBattle } from '../battle';
import { stepRts } from '../rtsRules';

export const POSE = { at: [0, 0, 0], yaw: 0, pitch: 0 };
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// #3477’s launch table as its branch has it (launchRules.js’s WINGS): handed to the plot, never kept by it
export const WINGS = Object.freeze({
  fighters: { id: 'fighters', label: 'TIE Fighter squadron', kind: 'tie', role: 'escort', count: 6, damage: 4 },
  interceptors: { id: 'interceptors', label: 'TIE Interceptor wing', kind: 'interceptor', role: 'intercept', count: 4, damage: 5 },
  bombers: { id: 'bombers', label: 'TIE Bomber flight', kind: 'tiebomber', role: 'strike', count: 3, damage: 18 },
});

// a cruiser with two guns off the starboard beam, a corvette ahead of her, and one fighter far off
export function fleet() {
  const battle = createBattle();
  addFoe(battle, { id: 'moncal-1', kind: 'moncal', at: [5000, 0, 0], velocity: [0, 0, -18], radius: 384, metres: 1200, hull: 600, shields: 360, guns: [[0.1, 0.02, -0.2], [-0.1, 0.02, 0.2]] });
  addFoe(battle, { id: 'corvette-2', kind: 'corvette', at: [4000, 0, -900], velocity: [0, 0, -18], radius: 48, metres: 150, hull: 75, shields: 45 });
  addFoe(battle, { id: 'xwing-f1', kind: 'xwing', small: true, at: [6000, 900, 3000], radius: 8, metres: 13.4, hull: 6 });
  return battle;
}
// a wing out of the bay as #3477’s launch leaves it: each friend with its wing, its role and its own bolt
export const wing = (battle, id, n, at = [0, -200, 0]) => Array.from({ length: n }, (_, i) => Object.assign(addFriend(battle, { id: `${id}-${i + 1}`, kind: WINGS[id].kind, at: [at[0] + i * 40, at[1], at[2]], target: null }), { wing: id, role: WINGS[id].role, damage: WINGS[id].damage }));
// the ship as the rules read her where no watch is by: her target, her course and her end
export const shipState = (over = {}) => ({ target: null, targetPart: null, course: { yaw: 0, pitch: 0, throttle: 0 }, end: null, ...over });
// a foe destroyed, as the battle’s own step says it: gone from the foes, and its kill event
export function dead(battle, id) {
  const foe = battle.foes.find((f) => f.id === id);
  battle.foes = battle.foes.filter((f) => f !== foe);
  return { type: 'kill', at: [...foe.at], kind: 'heavy', foe };
}
// what #3477’s stepBattle does for a friend with a role and no live target: it finds it another
export function reacquire(battle) {
  for (const fr of battle.friends) {
    if (battle.foes.some((f) => f.id === fr.target && f.hull > 0) || !fr.role) continue;
    fr.target = nearest(battle, fr.at, (f) => f.hull > 0)?.id ?? null;
  }
}
export function run(rts, battle, seconds, { ship = null, shipPose = POSE, each = null, battleToo = true } = {}) {
  const all = { events: [], orders: [] };
  for (let t = 0; t < seconds - 1e-9; t += 0.05) {
    const r = stepRts(rts, { battle, ship, shipPose, dt: 0.05, events: battleToo ? stepBattle(battle, 0.05) : [] });
    all.events.push(...r.events);
    all.orders.push(...r.orders);
    each?.(r);
  }
  return all;
}
export const given = (ship) => (r) => r.orders.forEach((o) => { if (o.type === 'target') Object.assign(ship, { target: o.id, targetPart: o.part ?? null }); else ship.course = { yaw: o.yaw, pitch: o.pitch, throttle: o.throttle }; });
