// The fight as the tour holds it: the battle's state (./battle.js), stepped once a frame whatever
// room is drawn, with the ship's own batteries firing on the command station's target a few a
// frame (./gunnery.js). What happened is kept for whichever view draws it. Pure.
//
//   createFight(watch, { onFighterHit }) → fight   onFighterHit({ damage, from, kind, by }): lent by the
//     page that mounts the fight (src/runtime does not import a map's struck state), told each time an
//     enemy bolt meets the flown fighter (from: where the bolt was fired, metres in space)
//   fight.battle → ./battle.js's state
//   fight.arm(side, opts)   the enemy's line laid out, once (./foeLine.js; the fighters circle the ship)
//   fight.manned: the battery the gunner has taken (the ship's own fire leaves it alone), or null
//   fight.mounts: { [battery id]: [x, y, z] } where a view has found the guns on the hull's surface
//   fight.world, fight.ground: a world the ship stands off ({ dir }: its way in the ship's frame) and a
//     ground target marked on it, for the attacks that need them (./attackRules.js)
//   fight.step(dt)   the heavy attacks' work, the ship's fire (none while its sensors are out), the
//     enemy's (./damageRules.js), the battle's step, then the enemy's hits on the ship's systems; its events onto fight.events
//   fight.drain() → [event]   the events since the last drain (a view that draws takes them; kept to KEEP)
//   fight.nextTarget() → { ok, why, foe }   the command station's target moved on to the next ship
//     of the line (the player's `target` order: refused away from the command station)

import { addFoe, createBattle, stepBattle } from './battle';
import { lineFrom } from './foeLine';
import { stepAttacks } from './attackRules';
import { enemyFire, sensorReach, strikes } from './damageRules';
import { bearingOf, shipFire } from './gunnery';
import { turnToShip } from './space';

export const KEEP = 64;

export function createFight(watch, { onFighterHit = null } = {}) {
  const battle = createBattle();
  let cursor = 0;
  let foeCursor = 0;
  let armed = false;
  let events = [];
  const fight = {
    battle,
    manned: null,
    mounts: null,
    // what each battery last reported (./gunnery.js's bearing): read every frame, never remade
    bearing: bearingOf(watch.ship()),
    // a world the ship stands off (its way in the ship's frame), and a ground target marked on it
    world: null,
    ground: null,
    sides: {},
    // where that world lay with the ship on its first heading (space): its way aboard follows the helm
    standing: null,
    get armed() { return armed; },
    arm(side, opts = {}) {
      if (armed) return;
      armed = true;
      for (const f of lineFrom(side, { round: () => watch.pose.at, ...opts })) addFoe(battle, f).name = f.name;
    },
    step(dt) {
      if (fight.standing) fight.world = { dir: turnToShip({ at: [0, 0, 0], yaw: watch.pose.yaw, pitch: watch.pose.pitch }, fight.standing.dir) };
      stepAttacks(watch, fight);
      // (blind, the ship's own batteries have nothing to lay on: only a gun laid by hand still fires)
      if (sensorReach(watch.ship()) > 0) cursor = shipFire(watch, battle, cursor, { manned: fight.manned, mounts: fight.mounts, bearing: fight.bearing });
      foeCursor = enemyFire(watch, fight, foeCursor);
      for (const e of stepBattle(battle, Math.min(Math.max(0, dt), 0.1))) events.push(e);
      for (const e of strikes(watch, fight, Math.min(Math.max(0, dt), 0.1))) {
        events.push(e);
        if (e.type === 'fighter-hit') onFighterHit?.({ damage: e.damage, from: e.from, kind: e.kind, by: e.by });
      }
      if (events.length > KEEP) events = events.slice(-KEEP);
    },
    drain() {
      const out = events;
      events = [];
      return out;
    },
    nextTarget() {
      const ships = battle.foes.filter((f) => !f.small);
      if (!ships.length) return { ok: false, why: 'target', foe: null };
      const at = ships.findIndex((f) => f.id === watch.ship().target);
      const foe = ships[(at + 1) % ships.length];
      return { ...watch.give({ type: 'target', id: foe.id }), foe };
    },
  };
  return fight;
}
