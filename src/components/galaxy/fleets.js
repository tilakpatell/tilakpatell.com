// The galaxy's capital fleets, standing at systems (the capital engagement's design, §5c): who stands
// where, by war, as rows in src/lib/capital/deploy.js's one shape, laid there by its standAt at true
// lengths and widths. Whom a fleet fights is not here: it is read from ./sides.js's wars (readFor), so
// there is no second list of who fights whom, and a garrison to one crew is a patrol hunting another.
// Every kind stands on the ruler with a model that loads (src/data/fleetTris.json); a fleet that cannot
// stand for want of one is in docs/superpowers/left/universe/capital-fleets-without-a-model.md.
//
//   FLEETS: [row]   each { system, war, fleet, ships, stance, standOff? }
//   SIDE_OF: { [war]: { [fleet]: side } }   a fleet's side in each war (sides.js's ids)
//   sideOfRow(row) → side id | null
//   readFor(row, crew) → 'own' | 'foe' | 'neutral'   how the row reads for a crew (a side id)
//   fleetsAt(system, war) → [row]

import { WARS, otherSide } from './sides';

export const SIDE_OF = Object.freeze({
  clone: Object.freeze({ republic: 'republic', separatist: 'separatists' }),
  gcw: Object.freeze({ empire: 'empire', rebel: 'rebel' }),
  remnant: Object.freeze({ empire: 'remnant', rebel: 'newrepublic' }),
});

const r = (war, system, fleet, stance, ships, extra = {}) => Object.freeze({ war, system, fleet, stance, ships: Object.freeze(ships.map(([kind, count]) => Object.freeze({ kind, count }))), ...extra });

export const FLEETS = Object.freeze([
  // the Galactic Civil War: the Empire at its seat and over the worlds it holds, the Rebellion's ships at its base
  r('gcw', 'coruscant', 'empire', 'garrison', [['destroyer', 2], ['lightcruiser', 2]]),
  r('gcw', 'hoth', 'empire', 'blockade', [['destroyer', 3]]),
  r('gcw', 'endor', 'empire', 'garrison', [['destroyer', 2], ['interdictor', 1]]),
  r('gcw', 'scarif', 'empire', 'blockade', [['destroyer', 2]]),
  r('gcw', 'yavin', 'rebel', 'patrol', [['nebulon', 1], ['hammerhead', 1], ['corvette', 2]]),
  // the Clone Wars: the Republic's fleets at its core worlds, the Separatists' at theirs and on the line
  r('clone', 'coruscant', 'republic', 'garrison', [['venator', 2], ['acclamator', 1]]),
  r('clone', 'kamino', 'republic', 'garrison', [['venator', 1], ['acclamator', 2]]),
  r('clone', 'geonosis', 'separatist', 'garrison', [['lucrehulk', 1], ['munificent', 2]]),
  r('clone', 'naboo', 'separatist', 'blockade', [['lucrehulk', 1], ['munificent', 1]]),
  // the Remnant War: what is left of the Empire at its seat
  r('remnant', 'mandalore', 'empire', 'garrison', [['destroyer', 1], ['lightcruiser', 2]]),
]);

export const sideOfRow = (row) => SIDE_OF[row.war]?.[row.fleet] ?? null;

export function readFor(row, crew) {
  const side = sideOfRow(row);
  if (!side || !crew) return 'neutral';
  if (crew === side) return 'own';
  return WARS[row.war] && otherSide(side) === crew ? 'foe' : 'neutral';
}

export const fleetsAt = (system, war) => FLEETS.filter((f) => f.system === system && (!war || f.war === war));
