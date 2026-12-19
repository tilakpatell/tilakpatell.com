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
//   fight.drain() → [event]   the events since the last drain (a view that draws takes them; kept to KEEP); each but a
//     hit and a strike carries a `seed` drawn in turn from the engagement's own (`seed`, SEED when none is given)
//   fight.reading({ station, fighter, mouth }) → lib/capital/reading.js's reading of this fight, the one every screen
//     and the decks' boards read
//   fight.engagement: the place's engagement (lib/capital/engagement.js) whose battle this is; a fight made is a
//     new engagement of the place (`place`, 'tour' by default). fight.tick(stamp): the engagement stepped on the
//     frame's own timestamp, once a frame whoever calls it (fight.step(dt) is what it runs, and a test's own step)
//   fight.nextPart() → { ok, why, foe, part, of }   the target's own guns taken one after another as the
//     thing the batteries are laid on ('gun:<n>'), then the whole ship again; 'parts' where it has none left
//   fight.sections, fight.hull: the Star Destroyer's own sections (lib/capital/sections.js, from its parts row)
//     and each hull section's health; an enemy hit through the shields takes SECTION_HIT off the section it
//     lands in, and a section's first time at nothing is { type: 'section-break', id, at: [[x, y, z]] (its
//     blasts' points, in space), local } on fight.events, for the draw to walk a chain of blasts along it
//   fight.nextTarget() → { ok, why, foe }   the command station's target moved on to the next ship
//     of the line (the player's `target` order: refused away from the command station)
//   fight.phase, fight.end: how the engagement goes and how it ended (lib/capital/outcome.js; the
//     engagement's design, 2026-12-17, §3 and §4). Each step it reads the enemy's capitals (a foe's
//     `struck` or `withdrawn` set by its own rules; one gone from the battle has broken up) and the
//     ship: lost with two hull sections broken or every core system out. Its events: { type: 'phase',
//     from, to }, { type: 'system-out' | 'system-back', ship: 'flown', side: 'ours', system },
//     { type: 'ship-lost', ship: 'flown', side: 'ours', kind, at, metres, mass (tonnes), sections
//     (broken, first first), velocity } (for the destruction lane to draw her end by her mass) and once
//     { type: 'fight-end', how: 'won' | 'lost' | 'broken-off', why, ship: 'flown' }. The end is the
//     ship's too (lib/capital/orders.js's endShip, through the holder), so her orders are refused from
//     then on; and once ended, neither the ship's guns, her heavy attacks nor the enemy's fire again.
//     A fight made again for the same ship begins a new engagement (lib/capital/flown.js's holder.begin)
//   Every drained event is in lib/capital/events.js's table, its common fields filled (`at`, `by`, `to`,
//     `weight`); a heavy attack gives { type: 'attack-begin', attack, target, ends } and { type: 'attack-end',
//     attack, target }; a launch from the bay { type: 'launch', ship, side, kind, count, fighters, mouth: { at, axis }
//     (in space), to } (how many, from which mouth, at whom); every bolt carries `born` and `muzzle`, read for its
//     flash and sound

import { addFoe, gunWorks, stepBattle } from './battle';
import { disengage, engagementAt } from '../../../lib/capital/engagement';
import { read } from '../../../lib/capital/reading';
import { lineFrom } from './foeLine';
import { stepAttacks } from './attackRules';
import { enemyFire, sensorReach, strikes } from './damageRules';
import { bearingOf, shipFire } from './gunnery';
import { fromShip, turnFromShip, turnToShip, velocityOf } from './space';
import { MOUTH } from './sortieRules';
import { HULLS } from '../../../data/hulls';
import { MASS_PER_M3 } from '../../../lib/capital/helm';
import { createOutcome, shipLost, stepOutcome, systemChanges } from '../../../lib/capital/outcome';
import { attitude } from '../../../lib/capital/events';
import { death } from '../../../lib/combat/flight/breakup';
import { ATTACKS } from '../../../lib/capital/attacks';
import { partsOf } from '../../../lib/combat/shipParts';
import { blastPoints, createSectionHealth, SECTION_HIT, sectionAt, sectionsOf } from '../../../lib/capital/sections';

// (the engagement's own: lib/capital/engagement.js; SECTION_HIT from lib/capital/sections.js)
export { KEEP, SEED } from '../../../lib/capital/engagement';
export { SECTION_HIT };

// a point of the ship's frame (metres, bow −z) as the parts table has it (lib/combat/shipParts.js: one long, nose +z)
const toParts = (p, L) => [p[0] / L, p[1] / L, -p[2] / L];
const fromParts = (u, L) => [u[0] * L, u[1] * L, -u[2] * L];

export function createFight(watch, { onFighterHit = null, place = 'tour', seed = undefined } = {}) {
  // the engagement of the place (lib/capital/engagement.js): a fight made is a new one, its battle and its events
  disengage(place);
  const engagement = engagementAt(place, { seed });
  const battle = engagement.battle;
  const reader = engagement.reader();
  // (a fight is a new engagement for the one ship, which outlives it: the last one's end is taken off before reading her hull)
  watch.holder.begin?.();
  const sections = watch.holder?.sections ?? sectionsOf(partsOf('destroyer'));
  const hull = watch.holder?.sectionHealth ?? createSectionHealth(sections);
  const L = HULLS.destroyer.metres;
  let cursor = 0;
  let foeCursor = 0;
  let armed = false;
  // (every event given goes to the engagement, shaped to lib/capital/events.js's table, for each of its readers)
  const events = { push: (e) => { if (e.t == null) e.t = battle.time; engagement.emit(e); } };
  let outcome = createOutcome();
  // the heavy attacks under way with the target each began on, and when each was last made ready again
  const attacking = {};
  // how many of the ship's own fighters the battle held at the last step (a launch is what has been added since)
  let friends = 0;
  const cooled = Object.fromEntries(Object.entries(watch.ship().attacks ?? {}).map(([id, a]) => [id, a.ready ?? 0]));
  let systems = watch.ship().systems;
  // the enemy's capitals as the outcome reads them
  const capitals = () => battle.foes.filter((f) => !f.small).map((f) => ({ id: f.id, at: f.at, state: f.struck ? 'struck' : f.withdrawn ? 'withdrawn' : 'fighting' }));
  // the ship's end, said once: her way through space and what went first, for the destruction lane
  const lostEvent = (t) => {
    const ship = watch.ship();
    const ahead = fromShip({ ...watch.pose, at: [0, 0, 0] }, [0, 0, -(ship.motion?.speed ?? 0)]);
    // what is gone (the broken sections, every system out) and how she goes: she splits at her seam with the
    // blow to spare (lib/combat/flight/breakup.js's death: the broken sections against the hull left), else burns
    const broken = hull.broken();
    const left = sections.hull.reduce((n, s) => n + (hull.health(s.id) ?? 0), 0);
    const out = Object.entries(ship.systems ?? {}).filter(([, s]) => s.out).map(([id]) => id);
    return { type: 'ship-lost', t, ship: 'flown', side: 'ours', kind: 'destroyer', at: [...watch.pose.at], metres: L, mass: MASS_PER_M3 * L ** 3, sections: broken, velocity: ahead, q: attitude(watch.pose), spin: [0, 0, 0], gone: [...broken, ...out], how: death(left, broken.length) };
  };
  // a struck system's battery ids that stand in a hull section (the ship's frame, bow −z, against the parts' frame)
  const gunsIn = (id) => Object.values(watch.ship().batteries ?? {}).filter((b) => sectionAt(sections, toParts(b.at, L)) === id).map((b) => b.id);
  const fight = {
    engagement,
    battle,
    // the frame's own timestamp (milliseconds): the engagement steps once a frame however many views call it
    tick(stamp) {
      engagement.step(stamp);
    },
    // the engagement's one reading (lib/capital/reading.js): what every screen and the decks' boards read, so
    // none works it out again (the lane manager's ruling, "one reading": #3001, 7800605465)
    reading({ station = watch.station, fighter = null, mouth = null } = {}) {
      return read({ ship: watch.ship(), battle, pose: watch.pose, now: watch.now, station, outcome: { phase: outcome.phase, end: outcome.end }, hull, sections: sections.hull.map((s) => s.id), fighter, mouth });
    },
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
    get phase() { return outcome.phase; },
    get end() { return outcome.end; },
    arm(side, opts = {}) {
      if (armed) return;
      armed = true;
      for (const f of lineFrom(side, { round: () => watch.pose.at, ...opts })) addFoe(battle, f).name = f.name;
    },
    step(dt) {
      if (fight.standing) fight.world = { dir: turnToShip({ at: [0, 0, 0], yaw: watch.pose.yaw, pitch: watch.pose.pitch }, fight.standing.dir) };
      // (ended, nobody fires again: the bolts already flying finish their flight)
      if (!outcome.end) {
        stepAttacks(watch, fight);
        // (blind, the ship's own batteries have nothing to lay on: only a gun laid by hand still fires)
        if (sensorReach(watch.ship()) > 0) cursor = shipFire(watch, battle, cursor, { manned: fight.manned, mounts: fight.mounts, bearing: fight.bearing, marked: fight.marked });
        foeCursor = enemyFire(watch, fight, foeCursor);
      }
      // (every bolt fired this frame, whoever fired it, carries when and where it left: a shot needs no event)
      for (const b of battle.bolts) if (b.born == null) b.born = battle.time, b.muzzle = [...b.at];
      battle.anchor = { at: [...watch.pose.at], velocity: velocityOf(watch.pose, watch.ship().motion) };
      const clamped = Math.min(Math.max(0, dt), 0.1);
      for (const e of stepBattle(battle, clamped)) events.push(e);
      for (const e of strikes(watch, fight, clamped)) {
        events.push(e);
        if (e.type === 'fighter-hit') onFighterHit?.({ damage: e.damage, from: e.from, kind: e.kind, by: e.by });
        // (through the shields, the hull section it lands in takes its share; the first time one breaks, its blasts)
        if (e.type === 'struck' && !e.shield && e.local) {
          const id = sectionAt(sections, toParts(e.local, L));
          if (id && hull.hurt(id, SECTION_HIT).broke) {
            const local = blastPoints(sections, id).map((u) => fromParts(u, L));
            const way = fromShip({ ...watch.pose, at: [0, 0, 0] }, [0, 0, -(watch.ship().motion?.speed ?? 0)]);
            events.push({ type: 'section-break', id, local, at: local.map((p) => fromShip(watch.pose, p)), ship: 'flown', side: 'ours', velocity: way, q: attitude(watch.pose), spin: [0, 0, 0], from: e.from ?? null, guns: gunsIn(id) });
          }
        }
      }
      const t = battle.time;
      // a launch from the bay: the fighters added since the last step, as one event a target (which bay, how many, at whom)
      if (battle.friends.length > friends) {
        const out = battle.friends.slice(friends);
        const mouth = { at: fromShip(watch.pose, MOUTH.at), axis: turnFromShip(watch.pose, MOUTH.axis) };
        for (const target of new Set(out.map((f) => f.target))) {
          const these = out.filter((f) => f.target === target);
          events.push({ type: 'launch', t, at: [...mouth.at], ship: 'flown', side: 'ours', kind: these[0].kind, count: these.length, fighters: these.map((f) => f.id), mouth, to: target ?? null });
        }
      }
      friends = battle.friends.length;
      // a heavy attack beginning and ending: which, and on what (the tractor's hold and the strike are drawn from these)
      // (begun when its cooldown starts again; ended when it leaves the ship's `active`, or at once for one
      // that lasts no time, the squadrons' launch)
      const ship = watch.ship();
      const active = ship.active ?? {};
      for (const [id, a] of Object.entries(ship.attacks ?? {})) {
        if ((a.ready ?? 0) <= (cooled[id] ?? 0)) continue;
        cooled[id] = a.ready;
        const target = ship.target ?? null;
        events.push({ type: 'attack-begin', t, attack: id, target, ends: t + (ATTACKS[id]?.lasts ?? 0) });
        if (id in active) attacking[id] = target;
        else events.push({ type: 'attack-end', t, attack: id, target });
      }
      for (const id of Object.keys(attacking)) if (!(id in active)) events.push({ type: 'attack-end', t, attack: id, target: attacking[id] }), delete attacking[id];
      const now = watch.ship().systems;
      for (const e of systemChanges(systems, now, { t })) events.push(e);
      systems = now;
      if (!outcome.end) {
        const lost = shipLost({ systems: now, broken: hull.broken(), sections: sections.hull.length });
        const r = stepOutcome(outcome, { t, dt: clamped, at: watch.pose.at, capitals: capitals(), lost });
        outcome = r.state;
        for (const e of r.events) {
          if (e.type === 'fight-end' && e.how === 'lost') events.push(lostEvent(t));
          events.push(e);
        }
        if (outcome.end) watch.holder.end(outcome.end);
      }
    },
    drain() {
      return reader.drain();
    },
    // a separate event reader off the one engagement (#3498), so RTS and sortie never steal fightDraw's events
    reader() {
      return engagement.reader();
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
  engagement.onStep((dt) => fight.step(dt));
  return fight;
}
