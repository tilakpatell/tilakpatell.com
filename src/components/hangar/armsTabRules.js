// The Hangar's Arms, as plain rules: the ship's three lines as they're
// fitted (the universe's armoury, weapons.js), each with what it does (a
// hit's damage, shots a second at the ship's stock pace, the shots in a
// burst, the ordnance rack), and the shipyard slot it's changed in; and a
// crew member's guns for the hand, their own first and then the ones any
// of them may pick (the galaxy's table, weaponRules.js), none for a Jedi
// (their blade is the Crew's) or for Artoo; and the skill tree's eight
// unique weapons, each open or naming the node that opens it. Pure, tested.
//
// Each gun also reads as meters, 0 to 1, for the tab's bars: a ship's on one
// scale, every ship gun's in the table (so the blaster reads quickest and
// the torpedoes heaviest a shot, whichever ship), a hand's on every hand
// gun's; none past full, whatever the skills add.
//
//   LINE_SLOT, STOCK_CADENCE
//   shipLines(ship, loadout, fx) → [{ line, name, weapon, damage, rate, shots, volley (a pull's damage), dps, rack: { ammo, reload } | null, meters: { volley, rate, dps } }]
//   handGuns(who, arms) → [{ id, name, about, damage, hit (a pull's damage), rate, range, heat, unique, meters: { damage, rate, range } }]
//   uniqueArms(arms) → [{ id, node, name, does, line (its words alone), fits ('Ordnance' | 'Secondary' | 'In the hand'), from, where ('ship' | 'hand'), slot (the shipyard's, a ship's), opens ('Skills · Guns · Seismic charge'), open }]
//   stepsTo(node, nodes, met) → [{ says, done } × 3]: what opening a unique weapon takes, in its order:
//     an achievement from its universe, a skill of its branch's tier above, then its own skill taken
// (`fx`, `arms`: the skill tree's effects and its fx.arms, the unique weapons opened)
// (`nodes`, `met`: the skill tree's nodes taken and useSkills().met, an achievement from a universe in)

import { HAND_WEAPONS, heroById, pickableWith } from '../galaxy/shared/arms';
import { SHIP_WEAPONS, createArmory } from '../universe/shared/hangar';
import { BRANCH_LABEL, KEY_LABEL, NODES } from './skills/tree';
import { CADENCE } from '../../lib/combat/flight/guns';

export const LINE_SLOT = { primary: 'guns', secondary: 'secondary', ordnance: 'ordnance' };
// each ship's seconds between blaster shots, as both maps fly them
// (lib/combat/flight/guns.js's CADENCE)
export const STOCK_CADENCE = CADENCE;

const share = (v, most) => Math.min(1, Math.round((v / most) * 100) / 100);
// (a ship gun's rate is the ship's pace over its own cadence, so a share of the quickest is the same at any pace)
const SHIP_MOST = Object.values(SHIP_WEAPONS).reduce((m, w) => ({ volley: Math.max(m.volley, w.damage * w.count), rate: Math.max(m.rate, 1 / w.cadence), dps: Math.max(m.dps, (w.damage * w.count) / w.cadence) }), { volley: 0, rate: 0, dps: 0 });

export function shipLines(ship, loadout, fx = undefined) {
  const arm = createArmory(ship, loadout, fx);
  const base = STOCK_CADENCE[ship] ?? 0.18;
  return [0, 1, 2].map((i) => {
    arm.select(i);
    const w = arm.weapon;
    const volley = w.damage * w.count;
    const rate = 1 / (base * w.cadence);
    const meters = { volley: share(volley, SHIP_MOST.volley), rate: share(1 / w.cadence, SHIP_MOST.rate), dps: share(volley / w.cadence, SHIP_MOST.dps) };
    return { line: arm.line, name: arm.name, weapon: arm.id, damage: w.damage, rate, shots: w.count, volley, dps: volley * rate, rack: w.heavy ? { ammo: w.ammo, reload: w.reload } : null, meters };
  });
}

const hitOf = (w) => w.damage * (w.pellets ?? 1);
const rateOf = (w) => (w.burst ?? 1) / w.every;
const HAND_MOST = Object.values(HAND_WEAPONS).reduce((m, w) => ({ damage: Math.max(m.damage, hitOf(w)), rate: Math.max(m.rate, rateOf(w)), range: Math.max(m.range, w.range) }), { damage: 0, rate: 0, range: 0 });

export function handGuns(who, arms = []) {
  const own = heroById(who)?.weapon;
  if (!own || own === 'saber') return [];
  return [own, ...pickableWith(arms).filter((g) => g !== own)]
    .filter((g) => HAND_WEAPONS[g])
    .map((id) => {
      const w = HAND_WEAPONS[id];
      const hit = hitOf(w);
      const rate = rateOf(w);
      const meters = { damage: share(hit, HAND_MOST.damage), rate: share(rate, HAND_MOST.rate), range: share(w.range, HAND_MOST.range) };
      return { id, name: w.name, about: w.about, damage: w.damage, hit, rate, range: w.range, heat: w.heat, unique: Boolean(w.unique), meters };
    });
}

const cap = (s) => s[0].toUpperCase() + s.slice(1);
export function uniqueArms(arms = []) {
  const open = Array.isArray(arms) ? arms : [];
  return Object.entries(NODES)
    .filter(([, n]) => n.arms)
    .map(([node, n]) => {
      const ship = SHIP_WEAPONS[n.arms]?.unique ? SHIP_WEAPONS[n.arms] : null;
      // (a ship's words name its line first: "Ordnance: dropped behind you…")
      const line = ship ? cap(n.line.replace(/^\w+: /, '')) : n.line;
      return {
        id: n.arms,
        node,
        name: n.name,
        does: ship ? n.line : `In the hand: ${n.line[0].toLowerCase()}${n.line.slice(1)}`,
        line,
        fits: ship ? cap(ship.line) : 'In the hand',
        from: cap(KEY_LABEL[n.key]),
        where: ship ? 'ship' : 'hand',
        slot: ship ? LINE_SLOT[ship.line] : null,
        opens: `Skills · ${BRANCH_LABEL[n.branch]} · ${n.name}`,
        open: open.includes(n.arms),
      };
    });
}

export function stepsTo(node, nodes = [], met = () => false) {
  const n = NODES[node];
  if (!n) return [];
  const taken = nodes.includes(node);
  const above = n.row === 1 || nodes.some((id) => NODES[id]?.branch === n.branch && NODES[id].row === n.row - 1);
  return [
    { says: `An achievement from ${KEY_LABEL[n.key] ?? 'its universe'}`, done: taken || Boolean(met(n.key)) },
    { says: `A ${BRANCH_LABEL[n.branch]} skill from tier ${n.row - 1}`, done: taken || above },
    { says: `Take ${n.name}, ${n.cost} points`, done: taken },
  ];
}
