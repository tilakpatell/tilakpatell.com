// The fight as the tour holds it: the battle's state (./battle.js), stepped once a frame whatever
// room is drawn, with the ship's own batteries firing on the command station's target a few a
// frame (./gunnery.js). What happened is kept for whichever view draws it. Pure.
//
//   createFight(watch, { onFighterHit }) → fight   onFighterHit({ damage, from, kind, by }): lent by the
//     page that mounts the fight (src/runtime does not import a map's struck state), told each time an
//     enemy bolt meets the flown fighter (from: where the bolt was fired, metres in space)
//   fight.battle → ./battle.js's state
//   fight.arm(side, opts)   the enemy's line laid out, once (./foeLine.js; the fighters circle the ship)
//   fight.marked: the fighter the player has marked (fight.mark(id), a fighter's id or null): every
//     point-defence battery takes it first while it lives (./gunnery.js's shipFire)
//   fight.manned: the battery the gunner has taken (the ship's own fire leaves it alone), or null
//   fight.mounts: { [battery id]: [x, y, z] } where a view has found the guns on the hull's surface
//   fight.world, fight.ground: a world the ship stands off ({ dir }: its way in the ship's frame) and a
//     ground target marked on it, for the attacks that need them (./attackRules.js)
//   fight.step(dt)   the heavy attacks' work, the ship's fire (none while its sensors are out), the
//     enemy's (./damageRules.js), the battle's step, then the enemy's hits on the ship's systems; its events onto fight.events
//   fight.drain() → [event]   the events since the last drain (a view that draws takes them; kept to KEEP)
//   fight.nextPart() → { ok, why, foe, part, of }   the target's own guns taken one after another as the
//     thing the batteries are laid on ('gun:<n>'), then the whole ship again; 'parts' where it has none left
//   fight.sections, fight.hull: the Star Destroyer's own sections (lib/capital/sections.js, from its parts row)
//     and each hull section's health; an enemy hit through the shields takes SECTION_HIT off the section it
//     lands in, and a section's first time at nothing is { type: 'section-break', id, at: [[x, y, z]] (its
//     blasts' points, in space), local } on fight.events, for the draw to walk a chain of blasts along it
//   fight.nextTarget() → { ok, why, foe }   the command station's target moved on to the next ship
//     of the line (the player's `target` order: refused away from the command station)

import { addFoe, createBattle, gunWorks, stepBattle } from './battle';
import { lineFrom } from './foeLine';
import { stepAttacks } from './attackRules';
import { enemyFire, sensorReach, strikes } from './damageRules';
import { bearingOf, shipFire } from './gunnery';
import { fromShip, turnToShip } from './space';
import { HULLS } from '../../../data/hulls';
import { partsOf } from '../../../lib/combat/shipParts';
import { blastPoints, createSectionHealth, sectionAt, sectionsOf } from '../../../lib/capital/sections';

export const KEEP = 64;
// what one enemy hit that gets through the shields takes off the hull section it lands in (a section's
// health is 1; lib/capital/sections.js): 25 such hits break one
export const SECTION_HIT = 0.04;

// a point of the ship's frame (metres, bow −z) as the parts table has it (lib/combat/shipParts.js: one long, nose +z)
const toParts = (p, L) => [p[0] / L, p[1] / L, -p[2] / L];
const fromParts = (u, L) => [u[0] * L, u[1] * L, -u[2] * L];

export function createFight(watch, { onFighterHit = null } = {}) {
  const battle = createBattle();
  const sections = sectionsOf(partsOf('destroyer'));
  const hull = createSectionHealth(sections);
  const L = HULLS.destroyer.metres;
  let cursor = 0;
  let foeCursor = 0;
  let armed = false;
  let events = [];
  const fight = {
    battle,
    sections,
    hull,
    manned: null,
    marked: null,
    mark(id) {
      const f = id ? fight.battle.foes.find((x) => x.id === id && x.small) : null;
      fight.marked = f ? f.id : null;
      return fight.marked;
    },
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
      if (sensorReach(watch.ship()) > 0) cursor = shipFire(watch, battle, cursor, { manned: fight.manned, mounts: fight.mounts, bearing: fight.bearing, marked: fight.marked });
      foeCursor = enemyFire(watch, fight, foeCursor);
      for (const e of stepBattle(battle, Math.min(Math.max(0, dt), 0.1))) events.push(e);
      for (const e of strikes(watch, fight, Math.min(Math.max(0, dt), 0.1))) {
        events.push(e);
        if (e.type === 'fighter-hit') onFighterHit?.({ damage: e.damage, from: e.from, kind: e.kind, by: e.by });
        // (through the shields, the hull section it lands in takes its share; the first time one breaks, its blasts)
        if (e.type === 'struck' && !e.shield && e.local) {
          const id = sectionAt(sections, toParts(e.local, L));
          if (id && hull.hurt(id, SECTION_HIT).broke) {
            const local = blastPoints(sections, id).map((u) => fromParts(u, L));
            events.push({ type: 'section-break', id, local, at: local.map((p) => fromShip(watch.pose, p)) });
          }
        }
      }
      if (events.length > KEEP) events = events.slice(-KEEP);
    },
    drain() {
      const out = events;
      events = [];
      return out;
    },
    // the target's own guns, one after another, then the whole ship again: the player's `target` order with a part
    nextPart() {
      const ship = watch.ship();
      const foe = battle.foes.find((f) => f.id === ship.target);
      if (!foe) return { ok: false, why: 'target', foe: null, part: null };
      const live = (foe.guns ?? []).map((_, i) => i).filter((i) => gunWorks(foe, i));
      if (!live.length) return { ok: false, why: 'parts', foe, part: null };
      const now = /^gun:(\d+)$/.exec(ship.targetPart ?? '');
      const at = now ? live.indexOf(Number(now[1])) : -1;
      const part = at + 1 < live.length ? live[at + 1] : null;
      return { ...watch.give({ type: 'target', id: foe.id, part: part == null ? null : `gun:${part}` }), foe, part, of: foe.guns.length };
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
